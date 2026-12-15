import { retryBase } from "../common.service.js";
import { simulateTradeApproval } from "../../blockchain/blockchain.service.js";
import { type TransactionInput } from "../../blockchain/type.js";
import { isError } from "ethers";
import { transactionRepository } from "../../repositories/transation.repository.js";
import { tradeApprovalTransactionRepository } from "../../repositories/trade-approval.repository.js";
import { submitTransaction, buildTransaction } from "./common.sevice.js";
import { authorizeTradeApprovalSubmission } from "../../grpc/market.client.js";
import { withGrpcRetry } from "../../utils/retry.js";
import { grpc } from "@content-trade/grpc-contract";
import { isGrpcError } from "../../grpc/error.js";

/**
 * Trade Approval Transaction 처리
 *
 * 흐름:
 *
 * 1. PROOF_COMPLETED → TX_PROCESSING
 * 2. TX Simulation
 * 3. TX 생성
 * 4. TX 전송
 * 5. txHash + nonce 확인
 * 6. DB 저장
 *
 * 확정적인 실패:
 *
 * TX_PROCESSING → FAILED
 *
 * TX 전송 성공:
 *
 * TX_PROCESSING → SUBMITTED
 * → RECEIPT_CHECK_REQUESTED
 */
export async function processTradeApproval(
    jobId: string,
): Promise<void> {
    // ============================================================
    // 1. 작업 선점
    // ============================================================

    const job = await claimTradeApprovalJobWithRetry(jobId);

    if (!job) {
        return;
    }

    // proof가 아직 생성되지 않은 stub은 처리하지 않는다.
    if (!job.proof || !job.publicSignals) {
        console.warn(
            `[transaction-worker] trade approval job has no proof yet: ` +
            `jobId=${job.approvalJobId!}`,
        );
        return;
    }
    try {
        // ============================================================
        // 2. TX Simulation
        // ============================================================

        const simulation = await simulateTradeApprovalWithRetry({
            jobId: job.approvalJobId!,
            proof: job.proof,
            publicSignals: job.publicSignals,
        });
        if (!simulation.success) {
            await failTradeApprovalJobWithRetry(
                job,
                simulation.reason,
            );

            return;
        }

        // ============================================================
        // 3. TX 생성
        // ============================================================

        const transaction = await buildTradeApprovalTransactionWithRetry({
            jobId: job.approvalJobId!,
            proof: job.proof,
            publicSignals: job.publicSignals,
        });

        // ============================================================
        // 4. 제출 권한 획득 (Market gRPC)
        // ============================================================
        try {
            const authorization = await authorizeTradeApprovalSubmissionWithRetry({
                jobId: job.approvalJobId!,
                purchaseId: job.purchaseId,
            });

            if (!authorization.authorized) {
                await failTradeApprovalJobWithRetry(
                    job,
                    authorization.message || "trade approval submission not authorized",
                );

                return;
            }
        } catch (error) {
            if (isGrpcError(error)) {
                if (
                    error.code === grpc.status.NOT_FOUND ||
                    error.code === grpc.status.INVALID_ARGUMENT
                ) {
                    await failTradeApprovalJobWithRetry(
                        job,
                        error.details,
                    );

                    return;
                }
            }

            throw error;
        }

        // ============================================================
        // 5. TX 전송
        // ============================================================
        const submitted = await submitTransaction(transaction);

        if (submitted.status === "FAILED") {
            await failTradeApprovalJobWithRetry(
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

        // discriminated union이므로
        // success === true이면 txHash / nonce가 보장된다.

        // ============================================================
        // 6. DB 저장
        // ============================================================

        const submittedJob = await markTradeApprovalSubmittedWithRetry({
            jobId: job.approvalJobId!,
            txHash: submitted.txHash,
            nonce: submitted.nonce,
        });

        if (!submittedJob) {
            return;
        }

        console.log(
            `[transaction-worker] trade approval SUBMITTED ` +
            `jobId=${job.approvalJobId!} ` +
            `txHash=${submitted.txHash} ` +
            `nonce=${submitted.nonce}`,
        );
    } catch (error) {
        console.error(
            `[transaction-worker] trade approval processing error ` +
            `jobId=${job.approvalJobId!}:`,
            error,
        );

        throw error;
    }
}


// ============================================================
// 1. Claim
// ============================================================

async function claimTradeApprovalJobWithRetry(
    jobId: string,
) {
    return retryBase(() => tradeApprovalTransactionRepository.claim(jobId), {
        operationName: `claim trade approval jobId=${jobId}`,
    });
}


// ============================================================
// 2. Simulation
// ============================================================

async function simulateTradeApprovalWithRetry(
    job: {
        jobId: string;
        proof: string;
        publicSignals: string;
    },
) {
    return retryBase(
        () => simulateTradeApprovalJob(job),
        {
            operationName: `simulate trade approval jobId=${job.jobId}`,
        },
    );
}

export async function simulateTradeApprovalJob(
    job: {
        jobId: string;
        proof: string;
        publicSignals: string;
    },
) {
    try {
        await simulateTradeApproval(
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
                `[transation-worker] trade approval simulation reverted ` +
                `jobId=${job.jobId} reason=${reason}`,
            );

            return {
                success: false,
                reason,
            };
        }

        // RPC / network 오류는 retryBase가 처리
        throw error;
    }
}


// ============================================================
// 3. TX 생성
// ============================================================

async function buildTradeApprovalTransactionWithRetry(
    job: {
        jobId: string;
        proof: string;
        publicSignals: string;
    },
): Promise<TransactionInput> {
    return retryBase(
        () => buildTransaction(job, "approveTrade"),
        {
            operationName: `build trade approval jobId=${job.jobId}`,
        },
    );
}

// ============================================================
// 4. 제출 권한 획득 (Market gRPC)
// ============================================================

async function authorizeTradeApprovalSubmissionWithRetry(
    input: { jobId: string; purchaseId: number },
) {
    return withGrpcRetry(
        () => authorizeTradeApprovalSubmission({
            purchaseId: input.purchaseId,
            jobId: input.jobId,
        }),
        { operationName: `authorize trade approval submission jobId=${input.jobId}` },
    );
}

// ============================================================
// 6. SUBMITTED 저장
// ============================================================

async function markTradeApprovalSubmittedWithRetry({
    jobId,
    txHash,
    nonce,
}: {
    jobId: string;
    txHash: string;
    nonce: number;
}) {
    return retryBase(() =>
        transactionRepository.markTradeApprovalSubmitted({
            jobId,
            txHash,
            nonce,
        }),
        { operationName: `mark trade approval SUBMITTED jobId=${jobId}` },
    );
}


// ============================================================
// FAILED
// ============================================================

async function failTradeApprovalJobWithRetry(
    job: {
        id: number;
        approvalJobId: string | null;
        purchaseId: number;
    },
    reason: string,
) {
    return retryBase(() => transactionRepository.failTradeApproval(job, reason), {
        operationName: `fail trade approval jobId=${job.approvalJobId!}`,
    });
}