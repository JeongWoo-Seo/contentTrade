import {
  createContentRegistrationProof,
  createTradeApproveProof,
} from "../proof/proof-generation.js";
import { deserializeTradeInput } from "./proof-message.js";
import type { ProofErrorMessage, ProofJobMessage, ProofResultMessage } from "./proof-message.js";

// Proof 전용 Child Process 스크립트.
// - Main Thread(child_process.fork)로부터 작업을 받아 동기식 WASM/snarkjs Proof 생성만 담당한다.
// - child_process는 isMainThread=true 이므로 snarkjs/ffjavascript의 web-worker(worker_threads 폴리필)가
//   정상 동작한다(worker_threads 안에서는 isMainThread=false라 import 시점에 크래시).
// - 결과(proof/publicSignals/encryption) 또는 오류를 반환한다. DB/gRPC/Kafka 처리는 수행하지 않는다.

// Proof Child는 동시에 하나의 Proof만 생성한다(직렬 처리).
// 수신한 작업을 큐에 쌓고 하나씩 순차로 처리한다.
const queue: ProofJobMessage[] = [];
let processing = false;

process.on("message", (message: ProofJobMessage) => {
  queue.push(message);
  void drain();
});

async function drain(): Promise<void> {
  if (processing) {
    return;
  }
  processing = true;
  try {
    while (queue.length > 0) {
      const message = queue.shift()!;
      await handleJob(message);
    }
  } finally {
    processing = false;
  }
}

async function handleJob(message: ProofJobMessage): Promise<void> {
  try {
    if (message.type === "CONTENT_REGISTRATION") {
      const outcome = await createContentRegistrationProof(message.input);
      post({
        type: "proof-result",
        jobId: message.jobId,
        outcome,
      });
    } else if (message.type === "TRADE_APPROVAL") {
      const outcome = await createTradeApproveProof(deserializeTradeInput(message.input));
      post({
        type: "proof-result",
        jobId: message.jobId,
        outcome,
      });
    } else {
      const unknownJob = message as { jobId: string };
      post({
        type: "proof-error",
        jobId: unknownJob.jobId,
        error: `unsupported job type`,
      });
    }
  } catch (error) {
    post({
      type: "proof-error",
      jobId: message.jobId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function post(message: ProofResultMessage | ProofErrorMessage): void {
  process.send?.(message);
}
