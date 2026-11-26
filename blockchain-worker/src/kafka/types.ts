import type { OutboxEventType, OutboxJobType } from "@prisma/client";

export type JobType =
  | "CONTENT_REGISTRATION"
  | "TRADE_APPROVAL";

export type EventType =
  | "TRANSACTION_FAILED"
  | "PROOF_FAILED"
  | "JOB_CONFIRMED";

// market-server와 동일한 작업 결과 메시지 구조.
export interface JobResultMessage {
  jobId: string;
  jobType: JobType;
  eventType: EventType;
  referenceId: number;
  // TRANSACTION_FAILED | PROOF_FAILED
  failureReason?: string;
  // JOB_CONFIRMED
  txHash?: string;
}

export interface AccountResultMessage {
  jobId: string;
  jobType: "ACCOUNT_REGISTRATION";
  eventType: string;
  result: "ACTIVE" | "REJECTED";
  reason?: string;
  referenceId: number;
}

export interface AccountRegistrationRequestMessage {
  jobId: string;
  jobType: "ACCOUNT_REGISTRATION";
  eventType: string;
  addr: string;
  txHash: string;
  referenceId: number;
}

export interface PurchaseRequestMessage {
  jobId: string;
  jobType: "PURCHASE_VERIFICATION";
  txHash: string;
  referenceId: number;
}

export interface PurchaseResultMessage {
  jobId: string;
  jobType: "PURCHASE_VERIFICATION";
  eventType: string;
  result: "APPROVING" | "REJECTED";
  reason?: string;
  referenceId: number;
}

export interface proofWorkMessage {
  jobId: string;
  jobType: "CONTENT_REGISTRATION" | "TRADE_APPROVAL";
  eventType: OutboxEventType;
}

export type ReceiptMessage = proofWorkMessage | AccountRegistrationRequestMessage | PurchaseRequestMessage;