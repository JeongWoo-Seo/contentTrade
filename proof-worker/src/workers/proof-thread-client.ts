import { fork, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import type {
  ContentRegistrationProofResult,
  CreateContentRegistrationProofInput,
  TradeApproveProofInput,
  TradeApproveProofResult,
} from "../service/proof.service.js";
import { serializeTradeInput } from "./proof-message.js";
import type {
  ProofJobMessage,
  ProofOutcome,
  ProofResultMessage,
  ProofThreadResponse,
} from "./proof-message.js";

interface PendingRequest {
  resolve: (message: ProofThreadResponse) => void;
  reject: (error: Error) => void;
}

/**
 * Proof 실행 Child Process 클라이언트.
 * - WASM/snarkjs Proof 생성 전용 Child Process 1개를 소유한다.
 * - child_process는 isMainThread=true 이므로 snarkjs/ffjavascript의 web-worker가 정상 동작한다.
 * - bigint 입력을 직렬화해 전달하고, 결과(proof/publicSignals/encryption)를 반환한다.
 * - 비정상 종료를 감지하고 다음 요청 시 재생성한다.
 */
export class ProofThreadClient {
  private child: ChildProcess;
  private pending = new Map<string, PendingRequest>();
  private alive = false;
  private stopping = false;

  constructor(private readonly clientId: string) {
    this.child = this.spawn();
  }

  private spawn(): ChildProcess {
    //url 형식의 경로를 파일시스템 형식 경로로 변환
    const modulePath = fileURLToPath(new URL("./proof-thread.js", import.meta.url));

    //modulePath	실행할 자식 프로세스 파일
    //[]	자식 프로세스에 전달할 실행 인자
    //serialization	IPC 데이터 직렬화 방식 advanced - node v8 버전 BigInt , map 등을 지원
    //stdio	부모와 자식의 표준 입출력 연결 방식
    //0	ignore	자식 stdin 사용 안 함
    //1	inherit	자식 stdout을 부모와 공유
    //2	inherit	자식 stderr을 부모와 공유
    //3	ipc	부모와 자식 간 메시지 통신 채널
    const child = fork(modulePath, [], {
      serialization: "advanced",
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });

    child.on("message", (message: ProofThreadResponse) => {
      const pending = this.pending.get(message.jobId);
      if (!pending) {
        return;
      }
      this.pending.delete(message.jobId);
      pending.resolve(message);
    });

    child.on("error", (error) => {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`[proof-thread:${this.clientId}] child process error:`, msg);
      this.alive = false;
      this.rejectAll(new Error(`proof child process error: ${msg}`));
    });

    child.on("exit", (code, signal) => {
      if (!this.stopping && code !== 0) {
        console.error(
          `[proof-thread:${this.clientId}] child process exited abnormally ` +
            `(code=${code} signal=${signal ?? "-"})`,
        );
      }
      this.alive = false;
      this.rejectAll(
        new Error(`proof child process exited (code=${code} signal=${signal ?? "-"})`),
      );
    });

    this.alive = true;
    return child;
  }

  async generateContentRegistration(
    input: CreateContentRegistrationProofInput,
  ): Promise<ProofOutcome<ContentRegistrationProofResult>> {
    const message = await this.request({
      type: "CONTENT_REGISTRATION",
      jobId: input.jobId,
      input,
    });
    return (message as ProofResultMessage).outcome as ProofOutcome<ContentRegistrationProofResult>;
  }

  async generateTradeApproval(
    input: TradeApproveProofInput,
  ): Promise<ProofOutcome<TradeApproveProofResult>> {
    const message = await this.request({
      type: "TRADE_APPROVAL",
      jobId: input.jobId,
      input: serializeTradeInput(input),
    });
    return (message as ProofResultMessage).outcome as ProofOutcome<TradeApproveProofResult>;
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.rejectAll(new Error("proof child process stopped"));
    this.child.kill();
    this.alive = false;
  }

  private request(job: ProofJobMessage): Promise<ProofThreadResponse> {
    // 비정상 종료 후에는 재생성한다.
    if (!this.alive) {
      this.child = this.spawn();
    }

    return new Promise<ProofThreadResponse>((resolve, reject) => {
      this.pending.set(job.jobId, { resolve, reject });
      try {
        this.child.send(job);
      } catch (error) {
        this.pending.delete(job.jobId);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private rejectAll(error: Error): void {
    for (const [jobId, pending] of this.pending) {
      pending.reject(error);
      this.pending.delete(jobId);
    }
  }
}
