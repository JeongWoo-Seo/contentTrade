import { performance } from "node:perf_hooks";
import { ProofThreadClient } from "../workers/proof-thread-client.js";

const JOB_COUNT = 3; // 측정할 증명 생성 작업 수
const CHILD_COUNT = 3; // Child 3 시나리오의 자식 프로세스 수

function makeInput(id: string) {
  return {
    jobId: id,
    registrationId: 1,
    originalText: "benchmark content",
    authorPkOwn: "0x1",
  };
}

async function main(): Promise<void> {
  console.log(
    `=== Proof 생성 처리량 비교: Main1+Child1(순차) vs Main1+Child${CHILD_COUNT}(병렬) ===\n`,
  );

  // ------------------------------------------------------------
  // 1. Main 1 + Child 1 (순차 처리)
  // ------------------------------------------------------------
  console.log(`--- 1) Main1 + Child1 (${JOB_COUNT}개 순차) ---`);
  const c1 = new ProofThreadClient("bench-seq");
  await c1.generateContentRegistration(makeInput("warm-seq")); // warm-up (WASM/zkey 캐시)
  const t1 = performance.now();
  for (let i = 0; i < JOB_COUNT; i++) {
    await c1.generateContentRegistration(makeInput(`seq-${i}`));
  }
  const d1 = performance.now() - t1;
  await c1.stop();
  console.log(`Main1+Child1: ${JOB_COUNT}개 ${(d1 / 1000).toFixed(1)}s\n`);

  // ------------------------------------------------------------
  // 2. Main 1 + Child 6 (병렬 처리)
  // ------------------------------------------------------------
  console.log(`--- 2) Main1 + Child${CHILD_COUNT} (${JOB_COUNT}개 병렬) ---`);
  const clients = Array.from(
    { length: CHILD_COUNT },
    (_, i) => new ProofThreadClient(`bench-conc-${i}`),
  );
  await Promise.all(
    clients.map((c, i) => c.generateContentRegistration(makeInput(`warm-conc-${i}`))), // warm-up
  );
  const t2 = performance.now();
  await Promise.all(
    Array.from({ length: JOB_COUNT }, (_, i) =>
      clients[i % CHILD_COUNT].generateContentRegistration(makeInput(`conc-${i}`)),
    ),
  );
  const d2 = performance.now() - t2;
  await Promise.all(clients.map((c) => c.stop()));
  console.log(`Main1+Child${CHILD_COUNT}: ${JOB_COUNT}개 ${(d2 / 1000).toFixed(1)}s\n`);

  // ------------------------------------------------------------
  // 3. 비교
  // ------------------------------------------------------------
  const throughput1 = JOB_COUNT / (d1 / 1000);
  const throughput2 = JOB_COUNT / (d2 / 1000);
  console.log("=== 비교 결과 ===");
  console.log(`Main1+Child1  : ${JOB_COUNT}개 ${(d1 / 1000).toFixed(1)}s  (처리량 ${throughput1.toFixed(4)} jobs/s)`);
  console.log(`Main1+Child${CHILD_COUNT} : ${JOB_COUNT}개 ${(d2 / 1000).toFixed(1)}s  (처리량 ${throughput2.toFixed(4)} jobs/s)`);
  console.log(`속도 향상(speedup): ${(d1 / d2).toFixed(2)}x`);
}

main().catch((error) => {
  console.error("benchmark failed:", error);
  process.exit(1);
});
