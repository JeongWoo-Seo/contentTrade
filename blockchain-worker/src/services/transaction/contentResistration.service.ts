import { retryWithMaxAttempts } from "../common.service.js";
import { withDbRetry } from "../../utils/retry.js";
import { simulateRegisterContent } from "../../blockchain/blockchain.service.js";
import { isError } from "ethers";
import { transactionRepository } from "../../repositories/transation.repository.js";
import { contentRegistrationTransactionRepository } from "../../repositories/content-registration.repository.js";
import { submitTransaction, buildTransaction } from "./common.sevice.js";

/**
 * Content Registration Transaction 처리
 *
 * 흐름:
 *
 * 1. PENDING → PROCESSING
 * 2. TX Simulation
 * 3. TX 생성
 * 4. TX 전송
 * 5. txHash + nonce 확인
 * 6. DB 저장 PROCESSING → SUBMITTED
 */
export async function processContentRegistration(
  jobId: string,
): Promise<void> {
  // ============================================================
  // 1. 작업 선점
  // ============================================================
  const job = await claimContentRegistrationJobWithRetry(jobId);

  if (!job) {
    return;
  }

  try {
    // ============================================================
    // 2. TX Simulation
    // ============================================================
    const simulation = await simulateContentRegistrationWithRetry(job);

    if (!simulation.success) {
      await failContentRegistrationWithRetry(
        job,
        simulation.reason,
      );

      return;
    }

    // ============================================================
    // 3. TX 생성
    // ============================================================
    const transaction = await buildContentRegistrationTransactioneWithRetry(job);

    // ============================================================
    // 4. TX 전송
    // ============================================================
    console.info(`[transaction-worker] operation=submitTransaction status=started jobId=${jobId}`);
    const submitted = await submitTransaction(transaction);

    if (submitted.status === "FAILED") {
      await failContentRegistrationWithRetry(
        job,
        submitted.reason,
      );

      return;
    }

    if (submitted.status === "UNKNOWN") {
      //recovery 에서 처리예정

      return;
    }

    // ============================================================
    // 5. txHash + nonce 확인
    // ============================================================
    if (!submitted.txHash || submitted.nonce === undefined) {
      return
    }

    // ============================================================
    // 6. DB 저장
    // ============================================================
    const submittedJdob = await markContentRegistrationSubmittedWithRetry({
      jobId: job.jobId,
      txHash: submitted.txHash,
      nonce: submitted.nonce,
    });

    if (!submittedJdob) {
      return;
    }

    console.log(
      `[transaction-worker] content registration SUBMITTED ` +
      `jobId=${job.jobId} ` +
      `txHash=${submitted.txHash} ` +
      `nonce=${submitted.nonce}`,
    );
  } catch (error) {
    console.error(
      `[transaction-worker] content registration  error ` +
      `jobId=${job.jobId}:`,
      error,
    );

    return;
  }
}

async function claimContentRegistrationJobWithRetry(
  jobId: string,
) {
  console.info(`[transaction-worker] operation=claimContentRegistrationJob status=started jobId=${jobId}`);

  return withDbRetry(
    () => contentRegistrationTransactionRepository.claim(jobId),
    {
      operationName: `claimContentRegistrationJob:${jobId}`,
    },
  );
}

async function simulateContentRegistrationWithRetry(
  job: {
    jobId: string;
    proof: string;
    publicSignals: string;
  },
) {
  console.info(`[transaction-worker] operation=simulateContentRegistration status=started jobId=${job.jobId}`);

  return retryWithMaxAttempts(
    () => simulateContentRegistrationJob(job),
    {
      operationName: `simulate content registration jobId=${job.jobId}`,
    },
  );
}

export async function simulateContentRegistrationJob(
  job: {
    jobId: string;
    proof: string;
    publicSignals: string;
  },
) {

  try {
    await simulateRegisterContent(
      job.proof,
      job.publicSignals,
    );

    return {
      success: true,
      reason: "",
    };
  } catch (error) {
    if (isError(error, "CALL_EXCEPTION")) {
      const reason =
        error.reason ??
        error.shortMessage ??
        "Contract execution reverted";

      console.error(
        `[transaction-worker] content registration simulation reverted ` +
        `jobId=${job.jobId} reason=${reason}`,
      );

      return {
        success: false,
        reason,
      };
    }

    // RPC / network 오류는 retryBase가 처리하도록 throw
    throw error;
  }
}

async function buildContentRegistrationTransactioneWithRetry(
  job: {
    jobId: string;
    proof: string;
    publicSignals: string;
  }) {
  console.info(`[transaction-worker] operation=buildContentRegistrationTransactione status=started jobId=${job.jobId}`);

  return retryWithMaxAttempts(
    () => buildTransaction(job, "registerContent"),
    {
      operationName: `build content registeration jobId=${job.jobId}`,
    },
  );
}

async function markContentRegistrationSubmittedWithRetry({
  jobId,
  txHash,
  nonce,
}: {
  jobId: string;
  txHash: string;
  nonce: number;
}) {
  console.info(`[transaction-worker] operation=markContentRegistrationSubmitted status=started jobId=${jobId}`);
  return withDbRetry(
    () =>
      transactionRepository.markContentRegistrationSubmitted({
        jobId,
        txHash,
        nonce,
      }),
    { operationName: `mark content registration SUBMITTED jobId=${jobId}` },
  );
}

async function failContentRegistrationWithRetry(
  job: {
    id: number;
    jobId: string;
    registrationId: number;
  },
  reason: string,
) {
  return withDbRetry(() => transactionRepository.failContentRegistration(
    job,
    reason
  ), {
    operationName: `fail content registration jobId=${job.jobId}`,
  });
}
