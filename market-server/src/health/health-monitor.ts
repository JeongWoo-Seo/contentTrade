import { env } from "../config/env.js";
import type { DependencySnapshot, DependencyStatus, HealthSnapshot } from "./types.js";

export interface HealthDeps {
  checkDb: () => Promise<boolean>;
  checkGrpcServer: () => boolean;
  checkKafka: () => boolean;
}

/**
 * Market Health Monitor.
 * - 주기적으로 DB / gRPC Server / Kafka 상태를 검사한다.
 * - 일시적 오류로 상태가 자주 바뀌지 않도록 연속 실패/성공 횟수로 판단한다.
 * - 최신 상태를 메모리에 저장하고, 외부 요청은 이 캐시된 상태만 반환한다.
 */
export class HealthMonitor {
  private timer: ReturnType<typeof setInterval> | null = null;
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private healthy = true;
  private lastCheckAt = 0;
  private dependencies: DependencySnapshot = {
    database: "UNKNOWN",
    grpcServer: "UNKNOWN",
    kafka: "UNKNOWN",
  };

  constructor(private readonly deps: HealthDeps) {}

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

  /** 캐시된 최신 상태 반환 (요청 시 실제 검사 없음). */
  getSnapshot(): HealthSnapshot {
    return {
      timestamp: this.lastCheckAt,
      healthy: this.healthy,
      dependencies: this.dependencies,
    };
  }

  async check(): Promise<void> {
    const dbOk = await this.deps.checkDb();
    const grpcOk = this.deps.checkGrpcServer();
    const kafkaOk = this.deps.checkKafka();

    this.lastCheckAt = Date.now();
    this.dependencies = {
      database: status(dbOk),
      grpcServer: status(grpcOk),
      kafka: status(kafkaOk),
    };

    const allHealthy = dbOk && grpcOk && kafkaOk;

    if (allHealthy) {
      this.consecutiveSuccesses += 1;
      this.consecutiveFailures = 0;
      if (!this.healthy && this.consecutiveSuccesses >= env.healthRecoveryThreshold) {
        this.healthy = true;
        console.log("[market-server] health recovered:", this.dependencies);
      }
    } else {
      this.consecutiveFailures += 1;
      this.consecutiveSuccesses = 0;
      if (this.healthy && this.consecutiveFailures >= env.healthFailureThreshold) {
        this.healthy = false;
        console.error("[market-server] health check failed:", this.dependencies);
      }
    }
  }
}

function status(ok: boolean): DependencyStatus {
  return ok ? "HEALTHY" : "UNHEALTHY";
}
