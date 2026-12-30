import { test } from "node:test";
import assert from "node:assert";
import { serializeTradeInput, deserializeTradeInput } from "../workers/proof-message.js";
import type { TradeApproveProofInput } from "../service/proof.service.js";

test("Trade 입력 bigint ↔ string 직렬화 라운드트립", () => {
  const input: TradeApproveProofInput = {
    jobId: "job-1",
    buyHistoryId: 42,
    cmAuth: "0xabc",
    cmSvr: "0xdef",
    pkOwnSvr: 12345678901234567890n,
    decrypted: {
      pk_own_auth: 1n,
      r_cm: 2n,
      fee_svr: 3n,
      fee_auth: 4n,
      h_k: 5n,
      pk_enc_cons: [6n, 7n],
    },
    dataEncKey: 98765432109876543210n,
  };

  const serialized = serializeTradeInput(input);
  // bigint가 string으로 직렬화됐는지 확인 (postMessage(structured clone) 대응)
  assert.equal(typeof serialized.pkOwnSvr, "string");
  assert.equal(typeof serialized.decrypted.pk_own_auth, "string");
  assert.equal(typeof serialized.decrypted.pk_enc_cons[0], "string");
  assert.equal(typeof serialized.dataEncKey, "string");

  const restored = deserializeTradeInput(serialized);
  assert.deepStrictEqual(restored, input);
});
