import "dotenv/config";

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }

  return value;
}

// proof-worker 환경 설정
export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",

  masterKey: requiredEnv("MASTER_KEY"),
  skEncSvr: requiredEnv("SK_ENC"),
  pkOwn: requiredEnv("PK_OWN"),

  // Kafka
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? "localhost:9092").split(","),
  kafkaGroupId: process.env.KAFKA_GROUP_ID ?? "proof-worker",
  kafkaClientIdPrefix: process.env.KAFKA_CLIENT_ID_PREFIX ?? "proof-worker",

  kafkaRequestTopic: process.env.KAFKA_PROOF_REQUESTED_TOPIC ?? "proof_requested",
  kafkaTransactionTopic: process.env.KAFKA_TRANSACTION_TOPIC ?? "blockchain_transaction",
  kafkaFailureTopic: process.env.KAFKA_JOB_FAILED_TOPIC ?? "proof_failed",

  // gRPC (market-server)
  marketGrpcHost: process.env.MARKET_GRPC_HOST ?? "localhost:50051",

  // 서버(인스턴스) 수 — Kafka topic partition 수 결정 (서버당 1 partition).
  // 현재 1대, 증설이 필요할 때마다 증가시킨다.
  proofServerCount: Number(process.env.PROOF_SERVER_COUNT ?? 1),

  // Health Monitor
  healthCheckIntervalMs: Number(process.env.HEALTH_CHECK_INTERVAL_MS ?? 5000),
  healthFailureThreshold: Number(process.env.HEALTH_FAILURE_THRESHOLD ?? 3),
  healthRecoveryThreshold: Number(process.env.HEALTH_RECOVERY_THRESHOLD ?? 3),
  workerHeartbeatIntervalMs: Number(process.env.WORKER_HEARTBEAT_INTERVAL_MS ?? 5000),
  workerUnresponsiveMs: Number(process.env.WORKER_UNRESPONSIVE_MS ?? 15000),

  // Health HTTP
  healthPort: Number(process.env.HEALTH_PORT ?? 8081),
};
