pragma circom 2.2.0;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/babyjub.circom";
include "circomlib/circuits/escalarmulany.circom";
include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";


// ======================================================
// Symmetric Encryption Decryption
//
// JS:
// mask = Poseidon(sk, r)
// plaintext = (ct - mask + p) % p
// ======================================================

template SymmetricDecrypt() {

    signal input r;
    signal input ct;
    signal input k;

    signal output plaintext;

    component hash = Poseidon(2);

    hash.inputs[0] <== k;
    hash.inputs[1] <== r;

    plaintext <== ct - hash.out;
}


// ======================================================
// Public Key Encryption Mask
//
// mask = Poseidon(k, index)
// ======================================================

template EncMask() {

    signal input k;
    signal input index;

    signal output mask;

    component hash = Poseidon(2);

    hash.inputs[0] <== k;
    hash.inputs[1] <== index;


    mask <== hash.out;
}


// ======================================================
// 3. Purchase Order
// ======================================================

template PurchaseOrder() {
    // ==================================================
    // PUBLIC INPUTS
    // ==================================================

    // 구매 커밋먼트
    signal input cm_auth;
    signal input cm_svr;

    // 기존 ENA 암호문
    // oldEna = { r, ct }
    signal input oldEna_r;
    signal input oldEna_ct;

    // 변경된 ENA 암호문
    // newEna = { r, ct }
    signal input newEna_r;
    signal input newEna_ct;

    // 공개키 암호화 결과 C
    signal input c0[2];
    signal input c1_auth;
    signal input c1_svr;
    signal input c2[7];


    // ==================================================
    // PRIVATE WITNESSES
    // ==================================================

    // 구매 수수료
    signal input fee_svr;
    signal input fee_auth;

    // 콘텐츠 키 해시
    signal input h_k;

    // 구매자/서버/작가 공개키
    signal input pk_enc_cons[2];
    signal input pk_enc_svr[2];
    signal input pk_enc_auth[2];
    signal input pk_own_svr;
    signal input pk_own_auth;


    // 커밋먼트 랜덤값
    signal input r_cm;

    // 공개키 암호화 랜덤값
    signal input r_enc;

    // 공태키 암호화 k
    signal input k_enc;

    // 대칭키 복호화 비밀키
    signal input k_ena;
    

    // ==================================================
    // 1. BALANCE VALIDATION
    //
    // ena = Dec(oldEna, k_ena)
    // ena = oldEna.ct - Poseidon(k_ena, oldEna.r)
    //
    // ena - ena_ = fee_svr + fee_auth
    // ==================================================

    signal totalFee;
    totalFee <== fee_svr + fee_auth;

    signal ena;

    component decOld = SymmetricDecrypt();

    decOld.r <== oldEna_r;
    decOld.ct <== oldEna_ct;
    decOld.k <== k_ena;

    ena <== decOld.plaintext;

    signal ena_;

    component decNew = SymmetricDecrypt();

    decNew.r <== newEna_r;
    decNew.ct <== newEna_ct;
    decNew.k <== k_ena;

    ena_ <== decNew.plaintext;
    ena === ena_ + totalFee;


    // ==================================================
    // 2. SERVER COMMITMENT VALIDATION
    //
    // cm_svr =
    // Poseidon(pk_own_svr, r_cm, fee_svr, h_k, pk_enc_cons)
    // ==================================================

    component cmSvrHash = Poseidon(6);

    cmSvrHash.inputs[0] <== pk_own_svr;
    cmSvrHash.inputs[1] <== r_cm;
    cmSvrHash.inputs[2] <== fee_svr;
    cmSvrHash.inputs[3] <== h_k;
    cmSvrHash.inputs[4] <== pk_enc_cons[0];
    cmSvrHash.inputs[5] <== pk_enc_cons[1];

    cm_svr === cmSvrHash.out;


    // ==================================================
    // 3. AUTHOR COMMITMENT VALIDATION
    //
    // cm_auth =
    // Poseidon(pk_own_auth, r_cm, fee_auth, h_k, pk_enc_cons)
    // ==================================================

    component cmAuthHash = Poseidon(6);

    cmAuthHash.inputs[0] <== pk_own_auth;
    cmAuthHash.inputs[1] <== r_cm;
    cmAuthHash.inputs[2] <== fee_auth;
    cmAuthHash.inputs[3] <== h_k;
    cmAuthHash.inputs[4] <== pk_enc_cons[0];
    cmAuthHash.inputs[5] <== pk_enc_cons[1];

    cm_auth === cmAuthHash.out;


    // ==================================================
    // 4. SHARED POINTS
    //
    // S_auth = r_enc * PK_enc_auth
    // S_svr  = r_enc * PK_enc_svr
    // ==================================================

    // r_enc -> 253 bits
    component rEncBits = Num2Bits(253);
    rEncBits.in <== r_enc;

    // S_auth = r_enc * PK_enc_auth
    component authSharedPoint = EscalarMulAny(253);

    authSharedPoint.p[0] <== pk_enc_auth[0];
    authSharedPoint.p[1] <== pk_enc_auth[1];

    for (var i = 0; i < 253; i++) {
        authSharedPoint.e[i] <== rEncBits.out[i];
    }

    // S_svr = r_enc * PK_enc_svr
    component svrSharedPoint = EscalarMulAny(253);

    svrSharedPoint.p[0] <== pk_enc_svr[0];
    svrSharedPoint.p[1] <== pk_enc_svr[1];

    for (var i = 0; i < 253; i++) {
        svrSharedPoint.e[i] <== rEncBits.out[i];
    }

    // ==================================================
    // 5. SHARED KEYS + C1 VALIDATION
    //
    // c1_auth = k_enc + Poseidon(S_auth.x, S_auth.y, 1)
    // c1_svr  = k_enc + Poseidon(S_svr.x, S_svr.y, 1)
    // ==================================================

    component authSharedKeyHash = Poseidon(2);

    authSharedKeyHash.inputs[0] <== authSharedPoint.out[0];
    authSharedKeyHash.inputs[1] <== authSharedPoint.out[1];

    c1_auth === k_enc + authSharedKeyHash.out;

    component svrSharedKeyHash = Poseidon(2);

    svrSharedKeyHash.inputs[0] <== svrSharedPoint.out[0];
    svrSharedKeyHash.inputs[1] <== svrSharedPoint.out[1];

    c1_svr === k_enc + svrSharedKeyHash.out;


    // ==================================================
    // 6. C0 VALIDATION
    //
    // C0 = r_enc * Base8
    // ==================================================

    var BASE8[2] = [
        5299619240641551281634865583518297030282874472190772894086521144482721001553,
        16950150798460657717958625567821834550301663161624707787222815936182638968203
    ];

    // C0 = r_enc * Base8
    component c0Calc = EscalarMulFix(253, BASE8);

    for (var i = 0; i < 253; i++) {
        c0Calc.e[i] <== rEncBits.out[i];
    }

    c0[0] === c0Calc.out[0];
    c0[1] === c0Calc.out[1];


    // ==================================================
    // 7. C1 VALIDATION
    //
    // C1[i] = message[i] + Poseidon(k, i)
    // ==================================================

    signal messages[7];

    messages[0] <== pk_own_auth;
    messages[1] <== r_cm;
    messages[2] <== fee_auth;
    messages[3] <== fee_svr;
    messages[4] <== h_k;
    messages[5] <== pk_enc_cons[0];
    messages[6] <== pk_enc_cons[1];

    component masks[7];

    for (var i = 0; i < 7; i++) {

        masks[i] = EncMask();

        masks[i].k <== k_enc;
        masks[i].index <== i;

        c2[i] === messages[i] + masks[i].mask;
    }
}


// ======================================================
// MAIN
// ======================================================

component main {
    public [
        cm_auth,
        cm_svr,

        oldEna_r,
        oldEna_ct,

        newEna_r,
        newEna_ct,

        c0,
        c1_auth,
        c1_svr,
        c2
    ]
} = PurchaseOrder();