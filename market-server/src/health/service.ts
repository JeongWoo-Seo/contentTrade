import type { HealthMonitor } from "./health-monitor.js";
import type { DependencySnapshot, HealthSnapshot } from "./types.js";

/**
 * Health Service.
 * - HealthMonitor가 캐시한 최신 상태를 읽어 HTTP/gRPC 응답 payload를 생성한다.
 * - 요청마다 실제 의존성 검사를 수행하지 않는다.
 */
export class HealthService {
  constructor(private readonly monitor: HealthMonitor) {}

  getSnapshot(): HealthSnapshot {
    return this.monitor.getSnapshot();
  }

  /** Liveness: 프로세스 생존 상태. */
  getLivePayload(): { status: "ok"; timestamp: number; uptime: number } {
    return {
      status: "ok",
      timestamp: Date.now(),
      uptime: process.uptime(),
    };
  }

  /** Readiness: 작업 처리 가능 상태. */
  getReadyPayload(): {
    status: "ready" | "not_ready";
    timestamp: number;
    dependencies: DependencySnapshot;
  } {
    const snapshot = this.monitor.getSnapshot();
    return {
      status: snapshot.healthy ? "ready" : "not_ready",
      timestamp: snapshot.timestamp,
      dependencies: snapshot.dependencies,
    };
  }

  /** 외부 의존성 최신 상태. */
  getDependenciesPayload(): {
    timestamp: number;
    dependencies: DependencySnapshot;
  } {
    const snapshot = this.monitor.getSnapshot();
    return {
      timestamp: snapshot.timestamp,
      dependencies: snapshot.dependencies,
    };
  }

  /** gRPC HealthCheck RPC 응답 payload. */
  getGrpcHealthPayload(): {
    healthy: boolean;
    status: string;
    database: string;
    grpcServer: string;
    kafka: string;
    timestamp: string;
  } {
    const snapshot = this.monitor.getSnapshot();
    return {
      healthy: snapshot.healthy,
      status: snapshot.healthy ? "HEALTHY" : "UNHEALTHY",
      database: snapshot.dependencies.database,
      grpcServer: snapshot.dependencies.grpcServer,
      kafka: snapshot.dependencies.kafka,
      timestamp: String(snapshot.timestamp),
    };
  }
}
