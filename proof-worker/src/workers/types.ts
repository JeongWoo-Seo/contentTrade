import type { ProofRequestedMessage } from "../kafka/types.js";

// ============================================================
// Worker 상태
// ============================================================

export type WorkerState =
  | "IDLE" // 작업 대기 (할당 가능)
  | "PROCESSING" // 작업 실행 중
  | "PAUSED" // 의존성 장애 등으로 중단
  | "ERROR" // 작업 중 오류 발생 (격리 대상)
  | "STOPPED"; // 종료

export interface WorkerSnapshot {
  id: string;
  state: WorkerState;
  currentJobId: string | null;
  lastHeartbeat: number;
  successCount: number;
  failureCount: number;
}

// ============================================================
// Job (Kafka 메시지 + partition/offset)
// ============================================================

export interface JobContext {
  message: ProofRequestedMessage;
  topic: string;
  partition: number;
  offset: string;
}



// ============================================================
// Worker Pool
// ============================================================

export interface PoolSnapshot {
  running: boolean;
  paused: boolean;
  total: number;
  active: number;
  queued: number;
  workers: WorkerSnapshot[];
}

// ============================================================
// Health
// ============================================================

export type DependencyStatus = "HEALTHY" | "UNHEALTHY" | "UNKNOWN";

export interface DependencySnapshot {
  db: DependencyStatus;
  marketGrpc: DependencyStatus;
  kafka: DependencyStatus;
}

export interface HealthSnapshot {
  timestamp: number;
  pool: PoolSnapshot;
  dependencies: DependencySnapshot;
}
