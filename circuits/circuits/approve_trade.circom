pragma circom 2.2.0;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/babyjub.circom";
include "circomlib/circuits/escalarmulany.circom";
include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";


template ApproveTrade() {

    /*
     * Public inputs
     *
     * 기존 libsnark:
     *   cm_del
     *   cm_own
     *   c0
     *   c1
     *   c2
     */
    signal input cm_auth;
    signal input cm_svr;

    signal input c0[2];
    signal input c1;
    signal input c2;


    /*
     * Prover witness
     *   r_cm
     *   h_k
     *   fee_auth
     *   fee_svr
     *   data_enc_key
     *   pk_enc_cons
     *   pk_own_auth
     *   pk_own_svr
     *   r_enc
     *   k_enc
     */
    signal input r_cm;
    signal input h_k;

    signal input fee_auth;
    signal input fee_svr;

    signal input data_enc_key;

    signal input pk_enc_cons[2];

    signal input pk_own_auth;
    signal input pk_own_svr;

    signal input r_enc;
    signal input k_enc;


    /*
     * ------------------------------------------------
     * 1. H(pk_own_auth || data_enc_key) == h_k
     * ------------------------------------------------
     */

    component hash_hk = Poseidon(2);

    hash_hk.inputs[0] <== pk_own_auth;
    hash_hk.inputs[1] <== data_enc_key;

    hash_hk.out === h_k;


    /*
     * ------------------------------------------------
     * 2. cm_own
     *
     * H(
     *   pk_own_auth,
     *   r_cm,
     *   fee_own,
     *   h_k,
     *   pk_enc_cons
     * ) == cm_own
     * ------------------------------------------------
     */

    component hash_cm_auth = Poseidon(6);

    hash_cm_auth.inputs[0] <== pk_own_auth;
    hash_cm_auth.inputs[1] <== r_cm;
    hash_cm_auth.inputs[2] <== fee_auth;
    hash_cm_auth.inputs[3] <== h_k;
    hash_cm_auth.inputs[4] <== pk_enc_cons[0];
    hash_cm_auth.inputs[5] <== pk_enc_cons[1];

    hash_cm_auth.out === cm_auth;


    /*
     * ------------------------------------------------
     * 3. cm_del
     *
     * H(
     *   pk_own_del,
     *   r_cm,
     *   fee_del,
     *   h_k,
     *   pk_enc_cons
     * ) == cm_del
     * ------------------------------------------------
     */

    component hash_cm_svr = Poseidon(6);

    hash_cm_svr.inputs[0] <== pk_own_svr;
    hash_cm_svr.inputs[1] <== r_cm;
    hash_cm_svr.inputs[2] <== fee_svr;
    hash_cm_svr.inputs[3] <== h_k;
    hash_cm_svr.inputs[4] <== pk_enc_cons[0];
    hash_cm_svr.inputs[5] <== pk_enc_cons[1];

    hash_cm_svr.out === cm_svr;


    /*
     * ------------------------------------------------
     * 4. c2
     *
     * data_enc_key + H(k_enc,0) == c2
     * ------------------------------------------------
     */

    component hash_k_enc = Poseidon(2);

    hash_k_enc.inputs[0] <== k_enc;
    hash_k_enc.inputs[1] <== 0;

    c2 === data_enc_key + hash_k_enc.out;



    /*
     * ------------------------------------------------
     * 5. c0,c1 checks
     *
     *
     * C0 = r_enc * Base8
     * S = r_enc * PK_enc_cons
     * c1 = k + Poseidon(S.x, S.y)
     *
     * ------------------------------------------------
    */

    // r_enc -> 253 bits
    component rEncBits = Num2Bits(253);
    rEncBits.in <== r_enc;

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


    // S = r_enc * PK_enc_auth
    component sharedPoint = EscalarMulAny(253);

    sharedPoint.p[0] <== pk_enc_cons[0];
    sharedPoint.p[1] <== pk_enc_cons[1];

    for (var i = 0; i < 253; i++) {
        sharedPoint.e[i] <== rEncBits.out[i];
    }

    component sharedKeyHash = Poseidon(2);

    sharedKeyHash.inputs[0] <== sharedPoint.out[0];
    sharedKeyHash.inputs[1] <== sharedPoint.out[1];

    c1 === k_enc + sharedKeyHash.out;
}


component main {public [
    cm_auth,
    cm_svr,
    c0,
    c1,
    c2
]} = ApproveTrade();