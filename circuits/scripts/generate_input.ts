import { generateSkOwn, deriveAccount, pointFromHex } from '../../frontend/src/utils/crypto/keys';
import { SymmetricKeyEncryption, PublicKeyEncryption } from '../../frontend/src/utils/crypto/encryption';
import { poseidonHash } from '../../frontend/src/utils/crypto/poseidon';
import { randomFieldElement, fromHex } from '../../frontend/src/utils/crypto/util';
import { SUBGROUP_ORDER } from '../../frontend/src/utils/crypto/constants';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// generate_trade 회로(PurchaseOrder)의 독립 테스트용 input.json을 생성한다.
//
// Frontend의 실제 데이터 생성 로직과 동일한 연산을 수행한다:
//  - deriveAccount(skOwn) → kENA (ENA 복호화 키)
//  - SymmetricKeyEncryption.create(kENA, 1).Enc(balance) → oldEna/newEna
//  - poseidonHash → cm_svr / cm_auth
//  - PublicKeyEncryption.Enc(pk_enc_svr, messages) → r_enc / c0 / c1
//
// 회로 제약조건:
//  - ena === ena_ + (fee_svr + fee_auth)  → balance === (balance - price) + price
//  - cm_svr === Poseidon(pk_own_svr, r, fee_svr, h_k, pk_enc_cons)
//  - cm_auth === Poseidon(pk_own_auth, r, fee_auth, h_k, pk_enc_cons)
//  - c0 === r_enc * Base8
//  - c1[i] === messages[i] + Poseidon(k, i, 2), messages = [pk_own_cons, r, fee_svr, fee_auth, h_k]

async function main(): Promise<void> {
  // 1. 구매자(consumer) 계정
  const cons = await deriveAccount(generateSkOwn());
  const k_enc = fromHex(cons.kENA); // ENA 복호화 키
  const pk_own_cons = fromHex(cons.pkOwn);
  const [pk_enc_cons_x, pk_enc_cons_y] = pointFromHex(cons.pkEnc);

  // 2. 서버(server) 계정
  const svr = await deriveAccount(generateSkOwn());
  const pk_own_svr = fromHex(svr.pkOwn);
  const [pk_enc_svr_x, pk_enc_svr_y] = pointFromHex(svr.pkEnc);

  // 3. 작가(author) 계정
  const auth = await deriveAccount(generateSkOwn());
  const pk_own_auth = fromHex(auth.pkOwn);

  // 4. 콘텐츠 키 해시 (h_k)
  const h_k = randomFieldElement();

  // 5. 가격
  const price = 1000n;

  // 6. 기존 잔액 및 ENA(oldEna/newEna) — kENA로 암호화
  const balance = 50000000000n;
  const symEnc = await SymmetricKeyEncryption.create(k_enc, 1);
  const oldEna = symEnc.Enc(balance);
  const newEna = symEnc.Enc(balance - price);

  // 7. 수수료 + 커밋먼트
  const fee_svr = 1n;
  const fee_auth = price - fee_svr;
  const r = randomFieldElement();
  const cm_svr = await poseidonHash([
    pk_own_svr, r, fee_svr, h_k, pk_enc_cons_x, pk_enc_cons_y,
  ]);
  const cm_auth = await poseidonHash([
    pk_own_auth, r, fee_auth, h_k, pk_enc_cons_x, pk_enc_cons_y,
  ]);

  // 8. 공개키 암호화 (서버 pk_enc로 5개 메시지 암호화)
  const pubEnc = await PublicKeyEncryption.create();
  const encrypted = pubEnc.Enc(
    [pk_enc_svr_x, pk_enc_svr_y],
    pk_own_cons,
    r,
    fee_svr,
    fee_auth,
    h_k,
  );


  // ---- 회로 제약조건 재계산 검증 (snarkjs witness 생성과는 별개) ----
  // 1) ena - ena_ === fee_svr + fee_auth
  const ena = symEnc.Dec(oldEna);
  const ena_ = symEnc.Dec(newEna);
  if (ena - ena_ !== fee_svr + fee_auth) {
    throw new Error(`balance constraint violated: ${ena - ena_} !== ${fee_svr + fee_auth}`);
  }

  // 2) cm_svr / cm_auth
  const cmSvrCheck = await poseidonHash([pk_own_svr, r, fee_svr, h_k, pk_enc_cons_x, pk_enc_cons_y]);
  const cmAuthCheck = await poseidonHash([pk_own_auth, r, fee_auth, h_k, pk_enc_cons_x, pk_enc_cons_y]);
  if (cmSvrCheck !== cm_svr || cmAuthCheck !== cm_auth) {
    throw new Error('commitment constraint violated');
  }

  // 3) c0 / c1 (서버 비밀키로 복호화해 원문 메시지와 일치하는지 확인)
  const skEncScalar = fromHex(svr.skEnc) % SUBGROUP_ORDER;
  const decrypted = pubEnc.Dec({ c0: encrypted.c0, c1: encrypted.c1 }, skEncScalar);
  const expected = [pk_own_cons, r, fee_svr, fee_auth, h_k];
  if (decrypted.length !== expected.length || decrypted.some((v, i) => v !== expected[i])) {
    throw new Error('c0/c1 constraint violated');
  }
  const input = {
    // public
    cm_svr: cm_svr.toString(),
    cm_auth: cm_auth.toString(),
    oldEna_r: oldEna.r.toString(),
    oldEna_ct: oldEna.ct.toString(),
    newEna_r: newEna.r.toString(),
    newEna_ct: newEna.ct.toString(),
    c0_x: encrypted.c0[0].toString(),
    c0_y: encrypted.c0[1].toString(),
    c1: encrypted.c1.map((v) => v.toString()),
    // private witnesses
    fee_svr: fee_svr.toString(),
    fee_auth: fee_auth.toString(),
    h_k: h_k.toString(),
    pk_enc_cons_x: pk_enc_cons_x.toString(),
    pk_enc_cons_y: pk_enc_cons_y.toString(),
    pk_own_cons: pk_own_cons.toString(),
    pk_own_svr: pk_own_svr.toString(),
    pk_own_auth: pk_own_auth.toString(),
    pk_enc_svr_x: pk_enc_svr_x.toString(),
    pk_enc_svr_y: pk_enc_svr_y.toString(),
    r: r.toString(),
    r_enc: encrypted.r_enc.toString(),
    k_enc: k_enc.toString(),
  };

  const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'input.json');
  writeFileSync(outPath, JSON.stringify(input, null, 2) + '\n');
  console.log(`[generate_input] wrote ${outPath}`);
  console.log('[generate_input] price =', price.toString());
  console.log('[generate_input] balance =', balance.toString());
  console.log('[generate_input] fee_svr =', fee_svr.toString(), '/ fee_auth =', fee_auth.toString());
}

main().catch((error) => {
  console.error('[generate_input] failed:', error);
  process.exit(1);
});
