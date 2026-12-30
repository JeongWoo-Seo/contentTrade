import type {
  ContentRegistrationProofResult,
  CreateContentRegistrationProofInput,
  TradeApproveProofInput,
  TradeApproveProofResult,
} from "../service/proof.service.js";

// ============================================================
// Worker Thread 메시지 프로토콜 (Main ↔ Worker Thread)
// ============================================================

export type ProofOutcome<T> =
  | { success: true; result: T }
  | { success: false; reason: string };

// bigint는 postMessage(structured clone)로 전달할 수 없으므로 string으로 직렬화한다.
export interface SerializedTradeApprovalInput {
  jobId: string;
  buyHistoryId: number;
  cmAuth: string;
  cmSvr: string;
  pkOwnSvr: string;
  decrypted: {
    pk_own_auth: string;
    r_cm: string;
    fee_svr: string;
    fee_auth: string;
    h_k: string;
    pk_enc_cons: [string, string];
  };
  dataEncKey: string;
}

export type ContentRegistrationJob = {
  type: "CONTENT_REGISTRATION";
  jobId: string;
  input: CreateContentRegistrationProofInput;
};

export type TradeApprovalJob = {
  type: "TRADE_APPROVAL";
  jobId: string;
  input: SerializedTradeApprovalInput;
};

export type ProofJobMessage = ContentRegistrationJob | TradeApprovalJob;

export type ProofResultMessage = {
  type: "proof-result";
  jobId: string;
  outcome:
    | ProofOutcome<ContentRegistrationProofResult>
    | ProofOutcome<TradeApproveProofResult>;
};

export type ProofErrorMessage = {
  type: "proof-error";
  jobId: string;
  error: string;
};

export type ProofThreadResponse = ProofResultMessage | ProofErrorMessage;

// ============================================================
// Trade approval 입력 bigint ↔ string 직렬화
// ============================================================

export function serializeTradeInput(
  input: TradeApproveProofInput,
): SerializedTradeApprovalInput {
  return {
    jobId: input.jobId,
    buyHistoryId: input.buyHistoryId,
    cmAuth: input.cmAuth,
    cmSvr: input.cmSvr,
    pkOwnSvr: input.pkOwnSvr.toString(),
    decrypted: {
      pk_own_auth: input.decrypted.pk_own_auth.toString(),
      r_cm: input.decrypted.r_cm.toString(),
      fee_svr: input.decrypted.fee_svr.toString(),
      fee_auth: input.decrypted.fee_auth.toString(),
      h_k: input.decrypted.h_k.toString(),
      pk_enc_cons: [
        input.decrypted.pk_enc_cons[0].toString(),
        input.decrypted.pk_enc_cons[1].toString(),
      ],
    },
    dataEncKey: input.dataEncKey.toString(),
  };
}

export function deserializeTradeInput(
  input: SerializedTradeApprovalInput,
): TradeApproveProofInput {
  return {
    jobId: input.jobId,
    buyHistoryId: input.buyHistoryId,
    cmAuth: input.cmAuth,
    cmSvr: input.cmSvr,
    pkOwnSvr: BigInt(input.pkOwnSvr),
    decrypted: {
      pk_own_auth: BigInt(input.decrypted.pk_own_auth),
      r_cm: BigInt(input.decrypted.r_cm),
      fee_svr: BigInt(input.decrypted.fee_svr),
      fee_auth: BigInt(input.decrypted.fee_auth),
      h_k: BigInt(input.decrypted.h_k),
      pk_enc_cons: [
        BigInt(input.decrypted.pk_enc_cons[0]),
        BigInt(input.decrypted.pk_enc_cons[1]),
      ],
    },
    dataEncKey: BigInt(input.dataEncKey),
  };
}
