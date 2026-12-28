// Market Health 상태 타입.

export type DependencyStatus = "HEALTHY" | "UNHEALTHY" | "UNKNOWN";

export interface DependencySnapshot {
  database: DependencyStatus;
  grpcServer: DependencyStatus;
  kafka: DependencyStatus;
}

export interface HealthSnapshot {
  timestamp: number;
  healthy: boolean;
  dependencies: DependencySnapshot;
}
