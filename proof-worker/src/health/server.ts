import express, { type Express } from "express";
import type { Server } from "node:http";
import type { Router } from "express";

/**
 * Express 기반 Health Check HTTP 서버.
 * Express 앱 생성 + HTTP 서버 실행/종료 + Graceful Shutdown을 담당한다.
 */
export class HealthServer {
  private server: Server | null = null;
  private readonly app: Express;

  constructor(private readonly port: number, router: Router) {
    this.app = express();
    this.app.disable("x-powered-by");
    this.app.use("/health", router);
  }

  /** HTTP 서버 실행. */
  startServer(): Promise<void> {
    return new Promise((resolve, reject) => {
      const server = this.app.listen(this.port);

      server.once("listening", () => {
        console.log(`[proof-worker] health server listening on :${this.port}`);
        resolve();
      });
      server.once("error", reject);

      this.server = server;
    });
  }

  /** HTTP 서버 종료 (Graceful Shutdown: 신규 연결 중단 + 진행 중 응답 완료 대기). */
  stopServer(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.server) {
        resolve();
        return;
      }
      const server = this.server;
      this.server = null;
      server.close(() => resolve());
    });
  }
}
