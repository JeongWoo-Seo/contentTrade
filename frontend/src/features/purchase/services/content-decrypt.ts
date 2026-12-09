import { poseidonHash } from '../../../utils/crypto/poseidon';
import { PublicKeyEncryption } from '../../../utils/crypto/encryption';
import { FIELD_PRIME } from '../../../utils/crypto/constants';

// ------------------------------------------------------------
// proof-worker의 content-encryption.ts(encryptContent/decryptContent)와
// 동일한 콘텐츠 대칭키 복호화.
//
//   CT_data[i] = (data[i] + Poseidon(dataEncKey + i, CT_r)) mod r
//   data[i]    = (CT_data[i] - Poseidon(dataEncKey + i, CT_r)) mod r
//   padded     = concat(fieldToBytes31(data[i]))
//   plaintext  = unpad(padded)
// ------------------------------------------------------------

const DATA_BLOCK_NUM = 487;
const DATA_BLOCK_BYTES = 31;
const PLAIN_TEXT_LENGTH_BYTES = 3;
const PADDED_CONTENT_BYTES = DATA_BLOCK_NUM * DATA_BLOCK_BYTES;
const MAX_CONTENT_BYTES = PADDED_CONTENT_BYTES - PLAIN_TEXT_LENGTH_BYTES - 1;

const textDecoder = new TextDecoder();

// field element(< 2^248) → 31-byte big-endian.
function fieldToBytes31(value: bigint): Uint8Array {
  const bytes = new Uint8Array(DATA_BLOCK_BYTES);
  let v = value;
  for (let i = DATA_BLOCK_BYTES - 1; i >= 0; i--) {
    bytes[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return bytes;
}

function concatBytes(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function unpadPlaintext(padded: Uint8Array): string {
  if (padded.length !== PADDED_CONTENT_BYTES) {
    throw new Error('Invalid padded plaintext length');
  }

  // 암호화 코드와 동일하게 3byte Big Endian으로 읽기
  const plaintextLength =
    (padded[0] << 16) |
    (padded[1] << 8) |
    padded[2];

  if (plaintextLength > MAX_CONTENT_BYTES) {
    throw new Error('Invalid plaintext length');
  }

  const markerIndex = PLAIN_TEXT_LENGTH_BYTES + plaintextLength;

  if (padded[markerIndex] !== 0x80) {
    throw new Error('Invalid padding marker');
  }

  for (let i = markerIndex + 1; i < padded.length; i++) {
    if (padded[i] !== 0x00) {
      throw new Error('Invalid padding');
    }
  }

  return textDecoder.decode(
    padded.subarray(PLAIN_TEXT_LENGTH_BYTES, markerIndex)
  );
}

/**
 * 암호문(CT_data, 487×32 bytes) + dataEncKey + CT_r 로 콘텐츠 원문을 복원한다.
 * proof-worker의 encryptContent와 동일한 알고리즘/패딩/인코딩을 사용한다.
 */
export async function decryptContent(
  encryptedData: Uint8Array,
  dataEncKey: bigint,
  ctR: bigint,
): Promise<string> {
  if (encryptedData.length !== DATA_BLOCK_NUM * 32) {
    throw new Error(`Invalid encrypted data length: ${encryptedData.length}`);
  }

  const CT_data: bigint[] = new Array(DATA_BLOCK_NUM);
  for (let i = 0; i < DATA_BLOCK_NUM; i++) {
    const slice = encryptedData.subarray(i * 32, (i + 1) * 32);
    let value = 0n;
    for (const byte of slice) {
      value = (value << 8n) | BigInt(byte);
    }
    CT_data[i] = value;
  }

  const data: Uint8Array[] = new Array(DATA_BLOCK_NUM);
  for (let i = 0; i < DATA_BLOCK_NUM; i++) {
    const hash = await poseidonHash([
      (dataEncKey + BigInt(i)) % FIELD_PRIME,
      ctR,
    ]);
    const plain = (CT_data[i] - hash + FIELD_PRIME) % FIELD_PRIME;
    data[i] = fieldToBytes31(plain);
  }

  return unpadPlaintext(concatBytes(data));
}

/**
 * approve_trade 트랜잭션의 publicSignals에서 암호화 데이터의 c0/c1/c2를 추출하고,
 * 사용자의 개인키 skEnc로 dataEncKey를 복원한다.
 *
 * approve_trade 회로 public signals 순서:
 *   [cm_auth, cm_svr, c0[0], c0[1], c1, c2]
 */
export async function recoverDataEncKey(
  publicSignals: string[],
  skEnc: bigint,
): Promise<bigint> {
  if (publicSignals.length < 6) {
    throw new Error(`Invalid publicSignals length: ${publicSignals.length}`);
  }

  const ciphertext = {
    c0: [BigInt(publicSignals[2]), BigInt(publicSignals[3])] as [bigint, bigint],
    c1: BigInt(publicSignals[4]),
    c2: [BigInt(publicSignals[5])],
  };

  const pubEnc = await PublicKeyEncryption.create();
  const decrypted = pubEnc.Dec(ciphertext, skEnc);

  if (decrypted.length !== 1) {
    throw new Error(`Unexpected decrypted message count: ${decrypted.length}`);
  }

  return decrypted[0];
}
