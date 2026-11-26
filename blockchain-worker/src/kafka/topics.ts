import type { OutboxEventType } from "@prisma/client";
import { env } from "../config/env.js";

// 단계별 Kafka topic
export const TOPICS = {
  transaction: env.kafkaTransactionTopic,
  receipt: env.kafkaReceiptTopic,
  result: env.kafkaResultTopic,
  jobResult: env.kafkaJobResultTopic,
  accountResult: env.kafkaTxReceiptResultTopic,
} as const;

// 단계별 Consumer Group
export const CONSUMER_GROUPS = {
  transaction: env.kafkaTransactionGroup,
  receipt: env.kafkaReceiptGroup,
  result: env.kafkaResultGroup,
} as const;

export function topicForEventType(eventType: OutboxEventType): string {
  switch (eventType) {
    case "TRANSACTION_REQUESTED":
      return TOPICS.transaction;
    case "RECEIPT_CHECK_REQUESTED":
      return TOPICS.receipt;
    case "TRANSACTION_COMPLETED":
      return TOPICS.result;
    case "TRANSACTION_FAILED":
    case "PROOF_FAILED":
      return TOPICS.jobResult;
    case "ACCOUNT_REGISTRATION_RESULT":
    case "PURCHASE_VERIFICATION_RESULT":
      return TOPICS.accountResult;
    default:
      throw new Error(`[blockchain-worker] unknown event type: ${eventType}`);
  }
}
