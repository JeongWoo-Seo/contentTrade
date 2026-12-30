// Proof 관련 공유 타입.
// service/proof.service.ts(Main Thread)와 proof/proof.service.js(Proof 생성)가 공유한다.
export interface DecryptedTradeOrder {
    pk_own_auth: bigint;
    r_cm: bigint;
    fee_svr: bigint;
    fee_auth: bigint;
    h_k: bigint;
    pk_enc_cons: [bigint, bigint];
}
