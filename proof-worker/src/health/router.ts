import { Router } from "express";
import type { HealthService } from "./service.js";

/**
 * Health Check Router.
 * - GET /health/live          — Liveness (프로세스/Event Loop)
 * - GET /health/ready         — Readiness (DB/gRPC/Kafka/Worker Pool)
 * - GET /health/workers       — Worker별 상세 상태
 * - GET /health/dependencies  — 외부 의존성 연결 상태
 */
export function createHealthRouter(service: HealthService): Router {
  const router = Router();

  router.get("/live", (_req, res) => {
    res.json(service.getLivePayload());
  });

  router.get("/ready", (_req, res) => {
    const payload = service.getReadyPayload();
    res.status(payload.status === "ready" ? 200 : 503).json(payload);
  });

  router.get("/workers", (_req, res) => {
    res.json(service.getWorkersPayload());
  });

  router.get("/dependencies", (_req, res) => {
    res.json(service.getDependenciesPayload());
  });

  return router;
}
