import { prisma } from "../lib/prisma.js";
import { isGrpcServerStarted } from "../grpc/grpc.server.js";
import { isProducerConnected } from "../kafka/producer.js";
import { areConsumersConnected } from "../kafka/consumer.js";
import { HealthMonitor } from "./health-monitor.js";
import { HealthService } from "./service.js";

// Market Health 단일 인스턴스 (HTTP Router + gRPC RPC가 공유).
export const healthMonitor = new HealthMonitor({
  checkDb: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  },
  checkGrpcServer: () => isGrpcServerStarted(),
  checkKafka: () => isProducerConnected() && areConsumersConnected(),
});

export const healthService = new HealthService(healthMonitor);
