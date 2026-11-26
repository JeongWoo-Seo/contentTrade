import { contentRegistrationTransactionRepository } from "../repositories/content-registration.repository.js";
import { completeContentRegistration } from "../grpc/market.client.js";
import { Market } from "@content-trade/grpc-contract";
import type { OutboxEventType, OutboxJobType } from "@prisma/client";
import { withDbRetry, withGrpcRetry } from "../utils/retry.js";

/**
 * TRANSACTION_COMPLETED 이벤트 처리.
 * CONTENT_REGISTRATION 성공 결과를 market-server에 gRPC로 전달한다.
 * (TRADE_APPROVAL 성공은 Kafka JOB_CONFIRMED로 전달하므로 여기서는 처리하지 않는다.)
 * 전달 성공 후 job을 삭제한다 (재전달 시 findByJobId가 null → idempotent skip).
 */
export async function processResult(
  jobId: string,
  jobType: OutboxJobType,
  eventType: OutboxEventType,
): Promise<void> {
  // blockchain_result에는 CONTENT_REGISTRATION 성공만 도달한다.
  if (jobType !== "CONTENT_REGISTRATION") {
    return;
  }
  await processContentRegistrationResult(jobId);
}

async function processContentRegistrationResult(
  jobId: string,
): Promise<void> {
  // --------------------------------------------------
  // Blockchain 단계 결과
  // --------------------------------------------------
  const job = await contentRegistrationTransactionRepository.findByJobId(jobId);

  if (!job) {
    // 이미 전송 완료되어 삭제된 Job
    return;
  }

  // --------------------------------------------------
  // Blockchain TX 성공
  // --------------------------------------------------
  if (job.status !== "CONFIRMED") {
    return;
  }

  const request: Market.CompleteContentRegistrationRequest = {
    jobId: job.jobId,
    registrationId: job.registrationId,

    encryptedData: job.encryptedData,
    encryptedDataKey: job.encryptedDataKey,
    ctR: job.ctR,
    encryptionVersion: job.encryptionVersion,
    hK: job.hK,
    hData: job.hData,
    hCt: job.hCt,

    txHash: job.txHash!,
  };

  //grpc
  await completeContentRegistrationWithRetry(request);

  await deleteContentRegistrationTransactionWithRetry(job.jobId, job.id);

  console.log(`[result-send-worker] content registration result sent jobId=${job.jobId}`);
}

async function deleteContentRegistrationTransactionWithRetry(
  jobId: string,
  id: number,
): Promise<void> {
  await withDbRetry(
    () => contentRegistrationTransactionRepository.delete(id),
    {
      operationName: `deleteContentRegistrationTransaction:${jobId}`,
    },
  );
}

async function completeContentRegistrationWithRetry(
  request: Market.CompleteContentRegistrationRequest,
): Promise<Market.CompleteContentRegistrationResponse> {
  return withGrpcRetry(
    () => completeContentRegistration(request),
    {
      operationName:
        `completeContentRegistration:${request.jobId}`,
    },
  );
}
