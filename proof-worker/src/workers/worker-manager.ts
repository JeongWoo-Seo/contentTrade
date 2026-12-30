import os from "node:os";
import { connectProducer, disconnectProducer, ensureTopics } from "../kafka/producer.js";
import { startServerConsumer, type ServerConsumerHandle } from "../kafka/consumer.js";
import { ProofRunner } from "./main-thread.js";
import { HealthMonitor } from "../health/health-monitor.js";
import { HealthServer } from "../health/server.js";
import { createHealthRouter } from "../health/router.js";
import { HealthService } from "../health/service.js";
import { checkMarketGrpcHealth, closeMarketClient } from "../grpc/market.client.js";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import type { JobContext } from "./types.js";

/**
 * WorkerManager — 서버당 1개의 Kafka Consumer + Worker Pool + Health Monitor를 조율한다.
 *
 * 흐름:
 *   Consumer(1) → Scheduler(WorkerPool) → Worker(proof 생성)
 *   Worker 완료 → OffsetTracker(연속 Offset Commit)
 *   Health Monitor(5초) → 장애 시 Pause / 복구 시 Resume
 */
export class WorkerManager {
  private pool: ProofRunner;
  private consumer: ServerConsumerHandle | null = null;
  private healthMonitor: HealthMonitor;
  private healthServer: HealthServer | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private stopping = false;

  constructor() {
    this.pool = new ProofRunner({
      onCompleted: (job) => this.onCompleted(job),
      onDependencyFailure: () => this.onDependencyFailure(),
      onSlotFreed: () => this.onSlotFreed(),
      onSlotFilled: () => this.onSlotFilled(),
    });

    this.healthMonitor = new HealthMonitor(
      {
        checkDb: () => this.checkDb(),
        checkMarketGrpc: () => checkMarketGrpcHealth(),
        checkKafka: () => this.consumer?.isConnected() ?? false,
        getPoolSnapshot: () => this.pool.snapshot(),
      },
      {
        onUnhealthy: () => this.pauseWork(),
        onRecovered: () => this.resumeWork(),
      },
    );
  }

  async start(): Promise<void> {
    await connectProducer();

    // Kafka topic 자동 생성 (partition 수 = 서버 수, 서버당 1 partition)
    await ensureTopics([
      { topic: env.kafkaRequestTopic, numPartitions: env.proofServerCount },
    ]);


    // 서버당 1개의 Kafka Consumer
    const clientId = `${env.kafkaClientIdPrefix}-${os.hostname()}-consumer`;
    this.consumer = await startServerConsumer({
      clientId,
      topic: env.kafkaRequestTopic,
      groupId: env.kafkaGroupId,
      shouldRun: () => !this.stopping, // 동작 가능 상태인지 확인
      onRebalancing: (rebalancing) => this.pool.setRebalancing(rebalancing),
      onMessage: async (message, topic, partition, offset) => {
        const job = { message, topic, partition, offset };
        // Prefetch 슬롯이 비워질 때까지 대기 + 재시도 (메시지 유실 방지)
        while (!this.pool.submit(job)) {
          if (this.consumer?.isRebalancing()) {
            return; // Rebalance 중 → 메시지 스킵 (미커밋 → 재전달)
          }
          await this.pool.waitForSlotFreed();
        }
      },
    });

    this.pool.start();

    // Worker Heartbeat (5초) — 처리 중 Worker의 heartbeat를 갱신
    this.heartbeatTimer = setInterval(() => {
      this.detectUnresponsiveWorkers();
    }, env.workerHeartbeatIntervalMs);

    // Health Monitor + HTTP (Express 기반)
    this.healthMonitor.start();
    const healthService = new HealthService(this.healthMonitor, () => this.pool.snapshot());
    this.healthServer = new HealthServer(env.healthPort, createHealthRouter(healthService));
    await this.healthServer.startServer();

    console.log(`[proof-worker] WorkerManager started (Main 1 + Proof Child 1)`);
  }

  async stop(): Promise<void> {
    this.stopping = true;

    // 1. 신규 메시지 수신 중단 + 신규 작업 실행 중단
    await this.consumer?.pauseAll();
    this.pool.pause();

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.healthMonitor.stop();
    if (this.healthServer) {
      await this.healthServer.stopServer();
      this.healthServer = null;
    }

    // 2. 진행 중인 작업이 마무리될 때까지 bounded 대기
    await this.waitForIdle(10_000);

    // 3. 리소스 정리
    await this.pool.stop();
    await this.consumer?.stop();
    await disconnectProducer();
    closeMarketClient();

    console.log("[proof-worker] WorkerManager stopped");
  }

  // ============================================================
  // Health check helpers
  // ============================================================

  private async checkDb(): Promise<boolean> {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  private detectUnresponsiveWorkers(): void {
    const now = Date.now();
    for (const worker of this.pool.snapshot().workers) {
      if (worker.state === "PROCESSING" && now - worker.lastHeartbeat > env.workerUnresponsiveMs) {
        console.warn(
          `[proof-worker] unresponsive worker ${worker.id} ` +
            `(jobId=${worker.currentJobId ?? "-"} heartbeat=${now - worker.lastHeartbeat}ms)`,
        );
      }
    }
  }

  // ============================================================
  // Pool callbacks
  // ============================================================

  private onCompleted(job: JobContext): void {
    // Proof 생성 + 결과 저장 + 결과 이벤트 발행 완료 → Offset + 1 Commit
    void this.consumer?.commitOffsets(job.topic, job.partition, Number(job.offset) + 1);
  }

  private onDependencyFailure(): void {
    // DB/gRPC 장애 → 신규 작업 실행 중단 (진행 중인 작업은 완료 유도)
    this.pauseWork();
  }

  private onSlotFilled(): void {
    // Prefetch 슬롯이 채워짐 → Kafka Consumer Pause (Backpressure)
    void this.consumer?.pauseAll();
  }

  private onSlotFreed(): void {
    // Prefetch 슬롯 해제 → Kafka Consumer Resume (단, 의존성 장애 Pause 중이면 Resume하지 않음)
    if (!this.dependencyPaused) {
      void this.consumer?.resumeAll();
    }
  }

  private dependencyPaused = false;

  private pauseWork(): void {
    this.dependencyPaused = true;
    this.pool.pause();
    void this.consumer?.pauseAll();
    console.warn("[proof-worker] work paused (dependency failure)");
  }

  private resumeWork(): void {
    this.dependencyPaused = false;
    this.pool.resume();
    console.log("[proof-worker] work resumed (health recovered)");
  }

  private async waitForIdle(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (this.pool.snapshot().active > 0 && Date.now() < deadline) {
      await sleep(200);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
