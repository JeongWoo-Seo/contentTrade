pragma circom 2.2.0;

include "circomlib/circuits/poseidon.circom";


// ============================================================
// Poseidon hash tree
//
// DATA_BLOCK_NUM = 484 기준
//
// 484 → 31 → 2 → 1
//
// Level 0 : Poseidon(16) × 31
// Level 1 : Poseidon(16) × 2
// Level 2 : Poseidon(2)  × 1
// ============================================================

template Poseidon16Tree(DATA_BLOCK_NUM) {

    var CHUNK_SIZE = 16;

    // --------------------------------------------------------
    // Level 0
    // DATA_BLOCK_NUM → ceil(DATA_BLOCK_NUM / 16)
    // --------------------------------------------------------

    var N1 = (DATA_BLOCK_NUM + 15) \ 16;

    signal input data[DATA_BLOCK_NUM];
    component level0[N1];

    for (var i = 0; i < N1; i++) {
        level0[i] = Poseidon(16);

        for (var j = 0; j < CHUNK_SIZE; j++) {
            var index = i * CHUNK_SIZE + j;
            if (index < DATA_BLOCK_NUM) {
                level0[i].inputs[j] <== data[index];
            } else {
                // 마지막 chunk padding
                level0[i].inputs[j] <== 0;
            }
        }
    }


    // --------------------------------------------------------
    // Level 1
    // N1 → ceil(N1 / 16)
    //
    // 484 → 31
    // 31 → 2
    // --------------------------------------------------------

    var N2 = (N1 + 15) \ 16;

    component level1[N2];

    for (var i = 0; i < N2; i++) {
        level1[i] = Poseidon(16);

        for (var j = 0; j < CHUNK_SIZE; j++) {
            var index = i * CHUNK_SIZE + j;
            if (index < N1) {
                level1[i].inputs[j] <== level0[index].out;
            } else {
                // 마지막 chunk padding
                level1[i].inputs[j] <== 0;
            }
        }
    }


    // --------------------------------------------------------
    // Level 2
    //
    // 2 → 1
    //
    // 실제 입력이 2개이므로 Poseidon(2) 사용
    // --------------------------------------------------------

    component root = Poseidon(2);

    root.inputs[0] <== level1[0].out;
    root.inputs[1] <== level1[1].out;


    // --------------------------------------------------------
    // Output
    // --------------------------------------------------------

    signal output out;

    out <== root.out;
}

template RegistContent(DATA_BLOCK_NUM) {

    signal input pk_own;
    signal input h_k;
    signal input h_ct;
    signal input h_data;

    signal input dataEncKey;

    signal input data[DATA_BLOCK_NUM];
    signal input CT_data[DATA_BLOCK_NUM];

    signal input CT_r;


    // ========================================================
    // h_k
    // ========================================================

    component hash_hk = Poseidon(2);

    hash_hk.inputs[0] <== pk_own;
    hash_hk.inputs[1] <== dataEncKey;

    hash_hk.out === h_k;


    // ========================================================
    // h_data
    // ========================================================

    component hash_data = Poseidon16Tree(DATA_BLOCK_NUM);

    for (var i = 0; i < DATA_BLOCK_NUM; i++) {
        hash_data.data[i] <== data[i];
    }

    hash_data.out === h_data;


    // ========================================================
    // CT_data[i] = data[i] + Poseidon(dataEncKey + i, CT_r)
    // ========================================================

    component hash_ct[DATA_BLOCK_NUM];

    for (var i = 0; i < DATA_BLOCK_NUM; i++) {

        hash_ct[i] = Poseidon(2);

        hash_ct[i].inputs[0] <== dataEncKey + i;
        hash_ct[i].inputs[1] <== CT_r;

        CT_data[i] === data[i] + hash_ct[i].out;
    }


    // ========================================================
    // h_ct
    // ========================================================

    component hash_ct_all = Poseidon16Tree(DATA_BLOCK_NUM);

    for (var i = 0; i < DATA_BLOCK_NUM; i++) {
        hash_ct_all.data[i] <== CT_data[i];
    }

    hash_ct_all.out === h_ct;
}


// ============================================================
// Main
// ============================================================

component main {public [
    pk_own,
    h_k,
    h_ct,
    h_data
]} = RegistContent(487);