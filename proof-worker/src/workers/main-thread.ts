import { env } from "../config/env.js";
import { decryptTradeOrder } from "../service/proof.service.js";
import type {
  ProofRequestedMessage,
  RegistrationProofRequestedMessage,
  TradeProofRequestedMessage,
} from "../kafka/types.js";
import {
  saveContentRegistrationWithRetry,
  findContentRegistrationByJobIdWithRetry,
  failJobOutboxWithRetry,
  findTradeApprovalByPurchaseIdWithRetry,
  getTradeApprovalWithRetry,
  verifyTradeOrder,
  saveTradeApprovalWithRetry,
  getContentRegistrationSourceWithRetry,
} from "../service/proof.service.js";
import { ProofThreadClient } from "./proof-thread-client.js";
import { PublicCiphertext } from "../crypto/encryption.js";
import { unwrapDataEncKey } from "../crypto/key-wrapping.js";
import { parseFieldElement } from "../crypto/poseidon.js";
import type {
  CreateContentRegistrationProofInput,
  ContentRegistrationProofResult,
  TradeApproveProofInput,
  TradeApproveProofResult,
} from "../proof/proof-generation.js";
import type { JobContext, PoolSnapshot, WorkerSnapshot, WorkerState } from "./types.js";

export interface ProofRunnerCallbacks {
  /** 작업 처리 완료(성공/스킵/비즈니스 실패) 통지 → Main이 Offset Commit을 수행한다. */
  onCompleted: (job: JobContext) => void;
  /** 의존성(DB/gRPC) 장애 통지 → Main이 Pause한다. */
  onDependencyFailure: (error: Error) => void;
  /** Prefetch 슬롯이 비워짐 → Main이 Kafka Consumer를 Resume한다. */
  onSlotFreed: () => void;
  /** Prefetch 슬롯에 작업이 등록됨 → Main이 Kafka Consumer를 Pause한다. */
  onSlotFilled: () => void;
}

// 준비 완료된 증명 입력 (DB/gRPC 조회·복호화·검증을 마친 상태)
type PreparedProof =
  | {
      kind: "content";
      message: RegistrationProofRequestedMessage;
      input: CreateContentRegistrationProofInput;
    }
  | {
      kind: "trade";
      message: TradeProofRequestedMessage;
      input: TradeApproveProofInput;
    };

// prepare() 결과: 증명 준비 완료 / 건너뜀 / 비즈니스 실패.
type PrepareOutcome =
  | { kind: "ready"; proof: PreparedProof }
  | { kind: "skip"; reason: string }
  | { kind: "failed"; reason: string };

type ProofResult = ContentRegistrationProofResult | TradeApproveProofResult;

/**
 * Proof Runner (Main Thread) — Main 1 + Child 1 + 단일 Prefetch.
 * - Proof Child Process 1개를 소유하고, 동시에 하나의 Proof만 생성한다.
 * - Child가 현재 작업의 Proof를 생성하는 동안, Main이 다음 작업을 미리 수신해 prepare(DB/gRPC)를 수행한다.
 * - Prefetch는 최대 1개이며, 현재 작업 완료(DB 저장 + Offset Commit) 후 Prefetch를 현재 작업으로 전환한다.
 */
export class ProofRunner {
  private readonly client: ProofThreadClient;

  private running = false;
  private paused = false;

  // 단일 Prefetch 슬롯 (Child 증명 생성 중에 다음 작업을 미리 prepare)
  private prefetched: {
    job: JobContext;
    preparedPromise: Promise<PrepareOutcome>;
  } | null = null;

  private active = false; // runLoop 실행 중 여부
  private slotFreedResolve: (() => void) | null = null; // submit 대기자 (Backpressure 재시도용)
  private rebalancing = false; // Kafka Rebalance 중 여부

  private state: WorkerState = "IDLE";
  private currentJobId: string | null = null;
  private lastHeartbeat = Date.now();
  private successCount = 0;
  private failureCount = 0;
  constructor(
    private readonly callbacks: ProofRunnerCallbacks,
    client?: ProofThreadClient,
  ) {
    this.client = client ?? new ProofThreadClient("proof-child");
  }


  start(): void {
    this.running = true;
  }

  /** 의존성 장애 등으로 신규 작업 실행을 중단한다. */
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    if (this.state === "IDLE") {
      this.state = "PAUSED";
    }
  }

  /** 복구 후 작업을 재개한다. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    if (this.state === "PAUSED" || this.state === "ERROR") {
      this.state = "IDLE";
      this.currentJobId = null;
    }
    void this.runLoop();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.state = "STOPPED";
    await this.client.stop();
  }

  snapshot(): PoolSnapshot {
    const worker: WorkerSnapshot = {
      id: "proof-child",
      state: this.state,
      currentJobId: this.currentJobId,
      lastHeartbeat: this.lastHeartbeat,
      successCount: this.successCount,
      failureCount: this.failureCount,
    };
    return {
      running: this.running,
      paused: this.paused,
      total: 1,
      active: this.state === "PROCESSING" ? 1 : 0,
      queued: this.prefetched !== null ? 1 : 0,
      workers: [worker],
    };
  }

  /**
   * Kafka 작업을 Prefetch 슬롯에 넣고 prepare를 시작한다.
   * Prefetch 슬롯이 이미 차있으면 false(Backpressure).
   */
  submit(job: JobContext): boolean {
    if (!this.running || this.paused || this.rebalancing) {
      return false;
    }
    if (this.prefetched !== null) {
      return false; // Prefetch 슬롯이 이미 차있음 → Backpressure
    }

    const preparedPromise = this.prepare(job.message);
    // unhandled rejection 방지 (실제 오류는 runLoop에서 promote 시 처리)
    preparedPromise.catch(() => {});
    this.prefetched = { job, preparedPromise };

    // Prefetch 슬롯이 채워짐 → Consumer Pause
    this.callbacks.onSlotFilled();

    void this.runLoop();
    return true;
  }

  /** Prefetch 슬롯이 비워질 때까지 대기 (submit이 false 반환 시 Consumer가 재시도에 사용). */
  waitForSlotFreed(): Promise<void> {
    if (this.prefetched === null || this.rebalancing) {
      return Promise.resolve(); // 이미 비어 있음 / Rebalance 중 → 즉시 resolve
    }
    return new Promise((resolve) => {
      this.slotFreedResolve = resolve;
    });
  }

  /** Kafka Rebalance 상태 전파. Rebalance 시작 시 대기 중인 submit을 해소해 블로킹을 방지한다. */
  setRebalancing(rebalancing: boolean): void {
    this.rebalancing = rebalancing;
    if (rebalancing) {
      const resolve = this.slotFreedResolve;
      this.slotFreedResolve = null;
      resolve?.();
    }
  }

  /**
   * 순차 처리 루프: Prefetch → 현재 작업 → prepare/generate/finish/Commit → 다음 Prefetch.
   */
  private async runLoop(): Promise<void> {
    if (this.active) {
      return;
    }
    this.active = true;
    try {
      while (this.running && !this.paused) {
        // 1. Prefetch → 현재 작업으로 전환
        const item = this.prefetched;
        this.prefetched = null;
        if (!item) {
          break;
        }

        // Prefetch 슬롯이 비워짐 → Consumer Resume + 대기자 해소
        const resolve = this.slotFreedResolve;
        this.slotFreedResolve = null;
        resolve?.();
        this.callbacks.onSlotFreed();

        this.state = "PROCESSING";
        this.currentJobId = item.job.message.jobId;
        this.heartbeat();

        try {
          const outcome = await item.preparedPromise;

          switch (outcome.kind) {
            case "ready": {
              // Proof 생성(Child) + DB 저장
              const result = await this.generate(outcome.proof);
              await this.finish(outcome.proof, result);
              break;
            }
            case "skip":
              // 이미 처리된 중복 Job 등 → Outbox 기록 없이 완료
              break;
            case "failed":
              // 비즈니스 검증 실패 → Outbox 실패 기록
              await failJobOutboxWithRetry(item.job.message, outcome.reason);
              break;
          }

          // Outbox 기록(필요 시) 성공 후에만 Offset Commit
          this.callbacks.onCompleted(item.job);

          this.successCount++;
          this.state = "IDLE";
        } catch (error) {
          this.failureCount++;
          this.handleDependencyFailure(error);
          break; // Pause 후 중단 (복구 시 runLoop 재구동)
        } finally {
          this.currentJobId = null;
          this.heartbeat();
        }
      }
    } finally {
      this.active = false;
    }
  }

  private async generate(prepared: PreparedProof): Promise<ProofResultOutcome> {
    if (prepared.kind === "content") {
      return this.client.generateContentRegistration(prepared.input);
    }
    return this.client.generateTradeApproval(prepared.input);
  }

  private async finish(
    prepared: PreparedProof,
    result: ProofResultOutcome,
  ): Promise<void> {
    if (!result.success) {
      // 비즈니스 실패(증명 생성 실패) → Outbox 기록 (Commit은 runLoop에서 수행)
      await failJobOutboxWithRetry(prepared.message, result.reason);
      return;
    }

    try {
      if (prepared.kind === "content") {
        await saveContentRegistrationWithRetry({
          jobId: prepared.message.jobId,
          registrationId: prepared.message.referenceId!,
          result: result.result as ContentRegistrationProofResult,
        });
      } else {
        const r = result.result as TradeApproveProofResult;
        await saveTradeApprovalWithRetry({
          purchaseId: prepared.message.referenceId!,
          jobId: prepared.message.jobId,
          proof: r.proof,
          publicSignals: r.publicSignals,
        });
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        // 다른 경로에서 이미 저장됨 → 중복 저장 방지
        return;
      }
      throw error;
    }
  }

  private handleDependencyFailure(error: unknown): void {
    const err = error instanceof Error ? error : new Error(String(error));
    this.state = "ERROR";
    console.error("[proof-runner] dependency failure:", err);
    this.callbacks.onDependencyFailure(err);
  }

  private heartbeat(): void {
    this.lastHeartbeat = Date.now();
  }

  // ============================================================
  // DB/gRPC 사전 준비 (prepare)
  // ============================================================

  /**
   * 증명 생성에 필요한 입력을 준비한다.
   * - ready: 증명 생성 준비 완료.
   * - skip: 이미 처리된 중복 Job 등 정상적으로 건너뜀.
   * - failed: 비즈니스 검증 실패.
   * - 의존성(DB/gRPC) 오류는 throw한다.
   */
  private async prepare(message: ProofRequestedMessage): Promise<PrepareOutcome> {
    if (message.jobType === "CONTENT_REGISTRATION") {
      return this.prepareContentRegistration(message);
    }
    if (message.jobType === "TRADE_APPROVAL") {
      return this.prepareTradeApproval(message);
    }
    return { kind: "skip", reason: "unknown jobType" };
  }

  private async prepareContentRegistration(
    message: RegistrationProofRequestedMessage,
  ): Promise<PrepareOutcome> {
    if (message.referenceId == null) {
      return { kind: "failed", reason: "registrationId is null" };
    }

    // idempotency: 이미 처리된 job은 증명을 재생성하지 않는다.
    const existing = await findContentRegistrationByJobIdWithRetry(message.jobId);
    if (existing) {
      return { kind: "skip", reason: `already processed: ${message.jobId}` };
    }

    const source = await getContentRegistrationSourceWithRetry(message.referenceId, message.jobId);

    return {
      kind: "ready",
      proof: {
        kind: "content",
        message,
        input: {
          jobId: message.jobId,
          registrationId: message.referenceId,
          originalText: source.originalText,
          authorPkOwn: source.authorPkOwn,
        },
      },
    };
  }

  private async prepareTradeApproval(
    message: TradeProofRequestedMessage,
  ): Promise<PrepareOutcome> {
    if (message.referenceId == null) {
      return { kind: "failed", reason: "referenceId is null" };
    }

    const existing = await findTradeApprovalByPurchaseIdWithRetry(message.referenceId);
    if (!existing) {
      return { kind: "failed", reason: "no trade request check" };
    }
    if (existing.approvalJobId === message.jobId) {
      return { kind: "skip", reason: `duplicate request: ${message.jobId}` };
    }

    // 복호화
    const tradeDataParsed = JSON.parse(existing.tradeData);
    const cipher: PublicCiphertext = {
      c0: [BigInt(tradeDataParsed.c0[0]), BigInt(tradeDataParsed.c0[1])],
      c1: BigInt(tradeDataParsed.c1_svr),
      c2: tradeDataParsed.c2.map((value: string) => BigInt(value)),
    };
    const decrypted = await decryptTradeOrder(cipher, BigInt(env.skEncSvr));

    // gRPC
    const tradeVerificationData = await getTradeApprovalWithRetry(message.referenceId, message.jobId);

    // 검증
    const pkOwnAuth = parseFieldElement(tradeVerificationData.pkOwnAuth);
    const pkOwnSvr = parseFieldElement(env.pkOwn);
    const verification = verifyTradeOrder({
      decrypted,
      cmSvr: tradeDataParsed.cm_svr,
      cmAuth: tradeDataParsed.cm_auth,
      price: BigInt(tradeVerificationData.price),
      hK: tradeVerificationData.hK,
      pkEncCons: tradeVerificationData.pkEncCons,
      pkOwnSvr,
      pkOwnAuth,
    });
    if (!verification.success) {
      return { kind: "failed", reason: verification.reason ?? "trade order verification failed" };
    }

    const dataEncKey = unwrapDataEncKey(
      tradeVerificationData.encryptedDataEncKey,
      Buffer.from(env.masterKey, "base64"),
    );

    return {
      kind: "ready",
      proof: {
        kind: "trade",
        message,
        input: {
          jobId: message.jobId,
          buyHistoryId: message.referenceId,
          cmAuth: tradeDataParsed.cm_auth,
          cmSvr: tradeDataParsed.cm_svr,
          pkOwnSvr,
          decrypted,
          dataEncKey,
        },
      },
    };
  }
}

type ProofResultOutcome =
  | { success: true; result: ProofResult }
  | { success: false; reason: string };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}
