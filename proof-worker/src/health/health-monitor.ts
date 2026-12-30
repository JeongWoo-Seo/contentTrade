import { env } from "../config/env.js";
import type {
  DependencySnapshot,
  DependencyStatus,
  PoolSnapshot,
} from "../workers/types.js";

export interface HealthDeps {
  checkDb: () => Promise<boolean>;
  checkMarketGrpc: () => Promise<boolean>;
  checkKafka: () => boolean;
  getPoolSnapshot: () => PoolSnapshot;
}

export interface HealthCallbacks {
  /** 장애 판정(3회 연속 실패) 시 호출 → 신규 작업 중단. */
  onUnhealthy: () => void;
  /** 복구 판정(3회 연속 성공) 시 호출 → 재개. */
  onRecovered: () => void;
}

/**
 * 독립적인 Health Monitor.
 * 5초마다 DB / Market gRPC / Kafka / Worker Pool 상태를 검사한다.
 * - 장애 판정: 3회 연속 실패
 * - 복구 판정: 3회 연속 성공
 */
export class HealthMonitor {
  private timer: ReturnType<typeof setInterval> | null = null;
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private ready = true;
  private lastCheckAt = 0;
  private dependencies: DependencySnapshot = {
    db: "UNKNOWN",
    marketGrpc: "UNKNOWN",
    kafka: "UNKNOWN",
  };

  constructor(
    private readonly deps: HealthDeps,
    private readonly callbacks: HealthCallbacks,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.check(), env.healthCheckIntervalMs);
    void this.check();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  get isReady(): boolean {
    return this.ready;
  }

  get lastCheck(): number {
    return this.lastCheckAt;
  }

  getDependencies(): DependencySnapshot {
    return this.dependencies;
  }

  async check(): Promise<void> {
    const [dbOk, grpcOk] = await Promise.all([
      safe(this.deps.checkDb),
      safe(this.deps.checkMarketGrpc),
    ]);
    const kafkaOk = this.deps.checkKafka();

    this.lastCheckAt = Date.now();
    this.dependencies = {
      db: status(dbOk),
      marketGrpc: status(grpcOk),
      kafka: status(kafkaOk),
    };

    const healthy = dbOk && grpcOk && kafkaOk;

    if (healthy) {
      this.consecutiveSuccesses += 1;
      this.consecutiveFailures = 0;

      if (!this.ready && this.consecutiveSuccesses >= env.healthRecoveryThreshold) {
        this.ready = true;
        console.log("[proof-worker] health recovered:", this.dependencies);
        this.callbacks.onRecovered();
      }
    } else {
      this.consecutiveFailures += 1;
      this.consecutiveSuccesses = 0;

      if (this.ready && this.consecutiveFailures >= env.healthFailureThreshold) {
        this.ready = false;
        console.error("[proof-worker] health check failed (3 consecutive):", this.dependencies);
        this.callbacks.onUnhealthy();
      }
    }
  }
}

async function safe(fn: () => Promise<boolean>): Promise<boolean> {
  try {
    return await fn();
  } catch {
    return false;
  }
}

function status(ok: boolean): DependencyStatus {
  return ok ? "HEALTHY" : "UNHEALTHY";
}
