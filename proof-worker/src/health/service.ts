import { monitorEventLoopDelay } from "node:perf_hooks";
import type {
  DependencySnapshot,
  HealthSnapshot,
  PoolSnapshot,
  WorkerSnapshot,
} from "../workers/types.js";
import type { HealthMonitor } from "./health-monitor.js";

/**
 * Health Check Service.
 * - DB/gRPC/Kafka/Worker Pool 상태 확인 로직과 응답 payload 생성 담당.
 * - 기존 HealthMonitor(주기 검사)와 HealthSnapshot 타입을 재사용한다.
 */
export class HealthService {
  // Event Loop 지연(lag) 측정용 히스토그램
  private readonly eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });

  constructor(
    private readonly monitor: HealthMonitor,
    private readonly getPoolSnapshot: () => PoolSnapshot,
  ) {
    this.eventLoopDelay.enable();
  }

  /** HealthSnapshot 조립 (기존 타입 재사용). */
  getSnapshot(): HealthSnapshot {
    return {
      timestamp: Date.now(),
      pool: this.getPoolSnapshot(),
      dependencies: this.monitor.getDependencies(),
    };
  }

  /** Liveness: 프로세스/Event Loop 상태. */
  getLivePayload(): {
    status: "ok";
    timestamp: number;
    uptime: number;
    eventLoopLagMs: number;
  } {
    return {
      status: "ok",
      timestamp: Date.now(),
      uptime: process.uptime(),
      eventLoopLagMs: Number((this.eventLoopDelay.percentile(99) / 1e6).toFixed(3)),
    };
  }

  /** Readiness: DB/gRPC/Kafka/Worker Pool 준비 상태. */
  getReadyPayload(): {
    status: "ready" | "not_ready";
    timestamp: number;
    dependencies: DependencySnapshot;
    pool: PoolSnapshot;
  } {
    const snapshot = this.getSnapshot();
    const ready =
      snapshot.dependencies.db === "HEALTHY" &&
      snapshot.dependencies.marketGrpc === "HEALTHY" &&
      snapshot.dependencies.kafka === "HEALTHY" &&
      snapshot.pool.running;

    return {
      status: ready ? "ready" : "not_ready",
      timestamp: snapshot.timestamp,
      dependencies: snapshot.dependencies,
      pool: snapshot.pool,
    };
  }

  /** Worker별 상세 상태. */
  getWorkersPayload(): {
    timestamp: number;
    workers: WorkerSnapshot[];
    queued: number;
    active: number;
    total: number;
  } {
    const snapshot = this.getSnapshot();
    return {
      timestamp: snapshot.timestamp,
      workers: snapshot.pool.workers,
      queued: snapshot.pool.queued,
      active: snapshot.pool.active,
      total: snapshot.pool.total,
    };
  }

  /** 외부 의존성 연결 상태. */
  getDependenciesPayload(): {
    timestamp: number;
    dependencies: DependencySnapshot;
  } {
    const snapshot = this.getSnapshot();
    return {
      timestamp: snapshot.timestamp,
      dependencies: snapshot.dependencies,
    };
  }
}
