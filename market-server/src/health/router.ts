import { Router } from "express";
import type { HealthService } from "./service.js";

/**
 * Health Check Router.
 * - GET /health/live          — 프로세스 생존 상태
 * - GET /health/ready         — 작업 처리 가능 상태
 * - GET /health/dependencies  — 각 의존성 최신 상태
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

  router.get("/dependencies", (_req, res) => {
    res.json(service.getDependenciesPayload());
  });

  return router;
}
