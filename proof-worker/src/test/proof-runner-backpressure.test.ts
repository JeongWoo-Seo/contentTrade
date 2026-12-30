import { test } from "node:test";
import assert from "node:assert";
import { ProofRunner } from "../workers/main-thread.js";
import type { ProofThreadClient } from "../workers/proof-thread-client.js";
import type { JobContext } from "../workers/types.js";
import type { ProofRequestedMessage } from "../kafka/types.js";

function makeJob(id: string): JobContext {
  return {
    message: {
      jobId: id,
      jobType: "UNKNOWN", // prepare가 null(스킵)을 반환하도록 DB/gRPC 없이 사용
      requestedAt: "",
      referenceId: 1,
    } as unknown as ProofRequestedMessage,
    topic: "t",
    partition: 0,
    offset: id,
  };
}

const mockClient = { stop: async () => {} } as unknown as ProofThreadClient;

test("submit: 슬롯이 비면 수락하고 onSlotFilled를 호출한다", async () => {
  const events: string[] = [];
  const runner = new ProofRunner(
    {
      onCompleted: () => events.push("completed"),
      onDependencyFailure: () => events.push("failure"),
      onSlotFreed: () => events.push("freed"),
      onSlotFilled: () => events.push("filled"),
    },
    mockClient,
  );
  runner.start();

  const accepted = runner.submit(makeJob("0"));
  assert.equal(accepted, true);
  assert.ok(events.includes("filled"), "슬롯 채움 시 onSlotFilled 호출");

  // skip(unknown jobType) 처리 완료 대기 → Commit + 슬롯 해제
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(events.includes("completed"), "처리 완료 시 onCompleted 호출");
  assert.ok(events.includes("freed"), "슬롯 해제 시 onSlotFreed 호출");
  assert.ok(!events.includes("failure"), "의존성 오류 없음");

  await runner.stop();
});

test("submit: 미시작/일시정지 상태에서는 false를 반환한다", () => {
  const runner = new ProofRunner(
    { onCompleted: () => {}, onDependencyFailure: () => {}, onSlotFreed: () => {}, onSlotFilled: () => {} },
    mockClient,
  );

  // 미시작 → false
  assert.equal(runner.submit(makeJob("0")), false);

  runner.start();
  runner.pause();
  // 일시정지 → false
  assert.equal(runner.submit(makeJob("1")), false);
});

test("waitForSlotFreed: 슬롯이 비워지면 resolve된다", async () => {
  const runner = new ProofRunner(
    { onCompleted: () => {}, onDependencyFailure: () => {}, onSlotFreed: () => {}, onSlotFilled: () => {} },
    mockClient,
  );
  runner.start();

  runner.submit(makeJob("0"));

  // 슬롯 해제 대기 (skip 처리 후 resolve)
  await runner.waitForSlotFreed();

  await runner.stop();
});

test("rebalance: rebalancing 중 submit은 거부되고, 해제 후 재개된다", async () => {
  const runner = new ProofRunner(
    { onCompleted: () => {}, onDependencyFailure: () => {}, onSlotFreed: () => {}, onSlotFilled: () => {} },
    mockClient,
  );
  runner.start();

  runner.setRebalancing(true);
  assert.equal(runner.submit(makeJob("0")), false, "rebalance 중 submit 거부");

  // rebalance 중 waitForSlotFreed는 즉시 resolve (블로킹 방지)
  await runner.waitForSlotFreed();

  runner.setRebalancing(false);
  assert.equal(runner.submit(makeJob("1")), true, "rebalance 해제 후 submit 수락");

  await runner.stop();
});
