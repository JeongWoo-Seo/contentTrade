import { performance } from "node:perf_hooks";
import { createContentRegistrationProof } from "../proof/proof-generation.js";
import { ProofThreadClient } from "../workers/proof-thread-client.js";

const INPUT = {
  jobId: "bench-content",
  registrationId: 1,
  originalText: "benchmark content for proof generation speed comparison",
  authorPkOwn: "0x1",
};

async function main(): Promise<void> {
  console.log("=== Proof 생성 속도 비교: 단일 프로세스 vs child_process.fork ===\n");

  // 1. 단일 프로세스 (inline, 현재 프로세스에서 groth16.fullProve 실행)
  console.log("--- 1) 단일 프로세스 ---");
  const singleStart = performance.now();
  const singleResult = await createContentRegistrationProof(INPUT);
  const singleDuration = performance.now() - singleStart;
  console.log(
    `단일 프로세스 result=${singleResult.success ? "success" : `failure(${singleResult.reason})`} ` +
      `duration=${singleDuration.toFixed(2)}ms`,
  );

  // 2. child_process.fork (ProofThreadClient가 fork한 자식 프로세스에서 실행)
  console.log("\n--- 2) child_process.fork ---");
  const client = new ProofThreadClient("bench");
  const forkStart = performance.now();
  const forkResult = await client.generateContentRegistration(INPUT);
  const forkDuration = performance.now() - forkStart;
  console.log(
    `fork result=${forkResult.success ? "success" : `failure(${forkResult.reason})`} ` +
      `duration=${forkDuration.toFixed(2)}ms`,
  );
  await client.stop();

  // 3. 비교
  const overhead = forkDuration - singleDuration;
  const ratio = (forkDuration / singleDuration - 1) * 100;
  console.log("\n=== 비교 결과 ===");
  console.log(`단일 프로세스      : ${singleDuration.toFixed(2)}ms`);
  console.log(`child_process.fork : ${forkDuration.toFixed(2)}ms`);
  console.log(`오버헤드(fork-단일): ${overhead.toFixed(2)}ms (${ratio.toFixed(2)}%)`);
}

main().catch((error) => {
  console.error("benchmark failed:", error);
  process.exit(1);
});
