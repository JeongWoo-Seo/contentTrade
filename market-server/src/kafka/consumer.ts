import type { Consumer } from "kafkajs";
import { createKafka } from "./kafka.js";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import type { JobResultMessage, AccountRegistrationResultMessage, AccountResultMessage, PurchaseResultMessage } from "./types.js";
import { novelService } from "../services/novel.service.js";
import { outboxRepository } from "../repositories/outbox.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { buyHistoryRepository } from "../repositories/buy-history.repository.js";
import { withDbRetry } from "../utils/retry.js";

const jobResultConsumer: Consumer = createKafka(
    `${env.kafkaServerIdPrefix}-job-result-consumer`,
).consumer({
    groupId: env.kafkaGroupId,
});

let jobResultConnected = false;

export async function connectJobResultConsumer(): Promise<void> {
    await jobResultConsumer.connect();
    jobResultConnected = true;

    await jobResultConsumer.subscribe({
        topic: env.kafkaMarketJobResultTopic,
        fromBeginning: false,
    });

    await jobResultConsumer.run({
        eachMessage: async ({ message }) => {
            if (!message.value) {
                return;
            }

            try {
                const data = JSON.parse(
                    message.value.toString()
                ) as JobResultMessage;

                console.log(`[market-server] recieve job result jobId=${data.jobId}`);
                await handleJobResult(data);
            } catch (error) {
                console.error("[market-server] failed to process job result", error);

                // 오류 발생시 kafka message는 commit 되지 않고 메시지를 재처리하도록 함
                throw error;
            }
        },
    });

    console.log("[market-server] Kafka JOB_RESULT consumer connected");
}

export async function disconnectJobResultConsumer(): Promise<void> {
    await jobResultConsumer.disconnect();
    jobResultConnected = false;
}

async function handleJobResult(
    message: JobResultMessage
): Promise<void> {
    if (message.jobType === "CONTENT_REGISTRATION") {
        if (message.eventType === "JOB_CONFIRMED") {
            console.log(`[market-server] ignore CONTENT_REGISTRATION JOB_CONFIRMED jobId=${message.jobId}`);
            return;
        }

        if (message.eventType === "TRANSACTION_FAILED" || message.eventType === "PROOF_FAILED") {
            await novelService.markContentRegistrationFailed({
                registrationId: message.referenceId,
                reason: message.failureReason ?? "",
            });
            return;
        }

        console.error(
            `[market-server] unknown eventType for CONTENT_REGISTRATION: ` +
            `eventType=${message.eventType} jobId=${message.jobId}`,
        );
        return;
    }

    if (message.jobType === "TRADE_APPROVAL") {
        if (message.eventType === "JOB_CONFIRMED") {
            await novelService.markTradeApprovalConfirmed({
                purchaseId: message.referenceId,
                approvalTxHash: message.txHash ?? "",
            });
            return;
        }

        if (message.eventType === "TRANSACTION_FAILED" || message.eventType === "PROOF_FAILED") {
            await novelService.markTradeApprovalFailed({
                purchaseId: message.referenceId,
                reason: message.failureReason ?? "",
            });
            return;
        }

        console.error(
            `[market-server] unknown eventType for TRADE_APPROVAL: ` +
            `eventType=${message.eventType} jobId=${message.jobId}`,
        );
        return;
    }

    // 알 수 없는 jobType은 처리하지 않고 오류 로그만 남긴다.
    console.error(
        `[market-server] unknown jobType: jobType=${message.jobType} eventType=${message.eventType} jobId=${message.jobId}`,
    );
}

// ============================================================
// 가입 확인 결과 Consumer
// ============================================================

// blockchain-worker가 발행하는 가입 확인 결과를 소비해 회원 상태를 전이한다.
// market_job_result와는 별도 group으로, 결과 토픽을 전용으로 소비한다.
const accountResultConsumer: Consumer = createKafka(
    `${env.kafkaServerIdPrefix}-account-result-consumer`,
).consumer({
    groupId: `${env.kafkaGroupId}-account-result`,
});

// Kafka 이벤트 로깅 (REQUEST_TIMEOUT/CONNECT/DISCONNECT/CRASH 원인 추적용)
function attachConsumerEvents(consumer: Consumer, label: string): void {
    consumer.on("consumer.connect", (event) => {
        console.log(`[market-server] ${label} CONNECT:`, event);
    });
    consumer.on("consumer.disconnect", (event) => {
        console.log(`[market-server] ${label} DISCONNECT:`, event);
    });
    consumer.on("consumer.crash", (event) => {
        console.error(
            `[market-server] ${label} CRASH: groupId=${event.payload.groupId} restart=${event.payload.restart}`,
            event.payload.error,
        );
    });
    consumer.on("consumer.network.request_timeout", (event) => {
        console.warn(`[market-server] ${label} REQUEST_TIMEOUT:`, event);
    });
}

attachConsumerEvents(jobResultConsumer, "job-result-consumer");
attachConsumerEvents(accountResultConsumer, "account-result-consumer");

let accountResultConnected = false;

export async function connectAccountResultConsumer(): Promise<void> {
    await accountResultConsumer.connect();
    accountResultConnected = true;
    await accountResultConsumer.subscribe({
        topic: env.kafkaTxReceiptResultTopic,
        fromBeginning: false,
    });

    await accountResultConsumer.run({
        eachMessage: async ({ message }) => {
            if (!message.value) {
                return;
            }

            try {
                const data = JSON.parse(
                    message.value.toString()
                ) as AccountResultMessage;

                console.log(`[market-server] recieve verification result jobId=${data.jobId}`);
                if (data.jobType === "PURCHASE_VERIFICATION") {
                    await handlePurchaseResult(data);
                } else {
                    await handleAccountResult(data);
                }
            } catch (error) {
                console.error("[market-server] failed to process account result", error);

                // 오류 발생시 commit하지 않아 재처리하도록 함
                throw error;
            }
        },
    });

    console.log("[market-server] Kafka account result consumer connected");
}

export async function disconnectAccountResultConsumer(): Promise<void> {
    await accountResultConsumer.disconnect();
    accountResultConnected = false;
}

export function areConsumersConnected(): boolean {
    return jobResultConnected && accountResultConnected;
}

/**
 * 가입 확인 결과 처리. jobId → outbox.referenceId(user.id)로 매핑해
 * 회원 상태를 ACTIVE/REJECTED로 전이한다(중복 메시지에도 멱등).
 */
export async function handleAccountResult(
    message: AccountRegistrationResultMessage
): Promise<void> {
    const outbox = await withDbRetry(
        () => outboxRepository.findByJobId(message.jobId),
        { operationName: `findOutboxByJobId:${message.jobId}` },
    );

    if (!outbox) {
        console.warn(`[market-server] account result for unknown jobId=${message.jobId} — skipping`);
        return;
    }

    await withDbRetry(
        () => userRepository.markAccountStatus(outbox.referenceId, message.result),
        { operationName: `markAccountStatus:${message.jobId}` },
    );

    console.log(
        `[market-server] account ${message.result} ` +
        `jobId=${message.jobId} userId=${outbox.referenceId}`
    );
}

/**
 * 구매 검증 결과 처리. jobId → outbox.referenceId(BuyHistory.id)로 매핑해
 * 구매 이력 상태를 APPROVING/REJECTED로 전이한다(중복 메시지에도 멱등).
 */
export async function handlePurchaseResult(
    message: PurchaseResultMessage
): Promise<void> {
    const outbox = await withDbRetry(
        () => outboxRepository.findByJobId(message.jobId),
        { operationName: `findOutboxByJobId:${message.jobId}` },
    );

    if (!outbox) {
        console.warn(`[market-server] purchase result for unknown jobId=${message.jobId} — skipping`);
        return;
    }

    // 거래 승인 작업을 위한 작업번호 생성 (APPROVING인 경우에만 사용)
    const tradeApprovalJobId = randomUUID();

    await withDbRetry(
        () => buyHistoryRepository.markPurchaseStatusWithOutbox({
            id: outbox.referenceId,
            status: message.result,
            rejectionReason: message.reason,
            tradeApprovalJobId,
        }),
        { operationName: `markPurchaseStatus:${message.jobId}` },
    );

    console.log(
        `[market-server] purchase ${message.result} ` +
        `jobId=${message.jobId} buyHistoryId=${outbox.referenceId}`
    );
}
