# Proof Worker 아키텍처

Proof Worker는 **Main Process 1 + Proof Child Process 1** 구조로 동작한다.
Main은 Kafka 수신·DB/gRPC 통신·결과 저장·Offset Commit을 담당하고, Proof Child는 Groth16 증명 생성만 전담한다.

## 1. 전체 구조

```mermaid
flowchart TB
    subgraph Main["Main Process (Main Thread)"]
        K["Kafka Consumer<br/>(consumer.ts)"]
        OT["OffsetTracker<br/>(offset-tracker.ts)"]
        PR["ProofRunner<br/>(proof-runner.ts)"]
        HM["HealthMonitor<br/>(health-monitor.ts)"]
        HTTP["HTTP Server<br/>(http-server.ts)"]
        DB[("PostgreSQL<br/>(prisma)")]
        GRPC["Market gRPC<br/>(market.client.ts)"]
        PROD["Kafka Producer<br/>(producer.ts)"]
        WM["WorkerManager<br/>(worker-manager.ts)"]
    end

    subgraph Child["Proof Child Process (child_process.fork)"]
        PT["proof-thread.ts<br/>(groth16.fullProve, singleThread:false)"]
        PG["proof-generation.ts<br/>(암호화 + 증명 생성)"]
    end

    Kafka[("Kafka<br/>proof_requested")] -->|메시지 수신| K
    K -->|jobId/partition/offset| OT
    K -->|JobContext| PR

    PR -->|DB 조회/저장| DB
    PR -->|gRPC 데이터 조회| GRPC
    PR -->|증명 요청| PT
    PT --> PG

    PR -->|결과 저장 + Outbox| DB
    PR -->|완료 → Offset Commit| OT
    OT -->|commitOffsets| K

    PR -->|BLOCKCHAIN_TRANSACTION 발행| PROD
    PROD --> Kafka

    HM -->|SELECT 1| DB
    HM -->|getConnectivityState| GRPC
    HM -->|isConnected| K
    HM -->|snapshot| PR
    HM -->|pause/resume| PR
    HTTP -->|상태 조회| HM

    WM -.->|구동/종료| K
    WM -.->|구동/종료| PR
    WM -.->|구동/종료| HM
    WM -.->|구동/종료| HTTP
```

## 2. 작업 처리 파이프라인 (파이프라이닝)

ProofRunner는 Child가 증명을 생성하는 동안 다음 작업의 DB/gRPC 사전 준비를 오버랩한다.

```mermaid
sequenceDiagram
    participant K as Kafka Consumer
    participant PR as ProofRunner (Main)
    participant DB as DB/gRPC
    participant PT as Proof Child

    K->>PR: Job A 수신 (submit)
    PR->>DB: prepare A (DB 조회 + gRPC)
    DB-->>PR: input A
    PR->>PT: generate A (fork IPC)
    Note over PR,DB: Child가 증명 생성 중 → prefetch
    PR->>DB: prepare B (다음 작업 사전 준비, 오버랩)
    DB-->>PR: input B
    PT-->>PR: proof A 반환
    PR->>DB: save A + Outbox 발행
    PR->>K: A 완료 → Offset Commit
    PR->>PT: generate B
    Note over PT: ...
    PT-->>PR: proof B 반환
    PR->>DB: save B + Outbox 발행
    PR->>K: B 완료 → Offset Commit
```

## 3. ProofRunner 내부 구조

```mermaid
flowchart LR
    subgraph ProofRunner["ProofRunner (Main)"]
        direction TB
        Q["queue: JobContext[]"]
        PF["prefetched:<br/>다음 작업 사전 준비 캐시"]
        State["state:<br/>IDLE/PROCESSING/PAUSED/ERROR/STOPPED"]
        Loop["runLoop():<br/>prepare → generate ∥ prefetch → finish"]
        CB["callbacks:<br/>onCompleted / onDependencyFailure / onBackpressure"]
    end

    Q --> Loop
    Loop --> PF
    Loop --> State
    Loop --> CB
    Loop -->|fork IPC| PTC["ProofThreadClient<br/>(proof-thread-client.ts)"]
    PTC -->|child_process.fork| PT["Proof Child<br/>(proof-thread.ts)"]
```

- **queue**: Kafka에서 수신한 작업(아직 준비 안 됨) 대기열
- **prefetched**: Child가 증명 생성 중일 때 미리 준비(DB/gRPC)한 다음 작업 1개
- **prepare**: DB 조회 + gRPC + 복호화/검증 → 증명 입력 생성. skip(이미 처리)/fail(비즈니스 실패)은 `null` 반환
- **generate**: Proof Child에 증명 생성 요청
- **finish**: 증명 결과 DB 저장 + Outbox 발행 + Offset Commit

## 4. HealthMonitor 구조

```mermaid
flowchart LR
    subgraph HM["HealthMonitor (5초 주기)"]
        direction TB
        CheckDB["checkDb: SELECT 1"]
        CheckGRPC["checkMarketGrpc: 채널 연결 상태"]
        CheckKafka["checkKafka: consumer 연결 여부"]
        Thresh["3회 연속 실패 → Pause<br/>3회 연속 성공 → Resume"]
    end

    CheckDB --> Thresh
    CheckGRPC --> Thresh
    CheckKafka --> Thresh
    Thresh -->|onUnhealthy| PR["ProofRunner.pause()<br/>+ Kafka pauseAll()"]
    Thresh -->|onRecovered| PR2["ProofRunner.resume()<br/>+ Kafka resumeAll()"]
```

## 5. 파일 역할

### `src/workers/` (핵심 조율)

| 파일 | 역할 |
|---|---|
| `worker-manager.ts` | 진입점 조율자. Kafka Consumer + ProofRunner + HealthMonitor + HTTP를 구동/종료, OffsetTracker 연결 |
| `proof-runner.ts` | **단일 Child 파이프라인 러너**. prepare/generate/finish + prefetch + 상태/Backpressure 관리 |
| `proof-thread-client.ts` | Proof Child 1개 소유. `child_process.fork` + IPC. bigint 직렬화. 비정상 종료 감지/재생성 |
| `proof-thread.ts` | Proof Child 스크립트. `groth16.fullProve`(singleThread:false) 직렬 처리(1개씩) |
| `proof-message.ts` | Main↔Child 메시지 프로토콜 + bigint↔string 직렬화 |
| `types.ts` | WorkerState, JobContext, PoolSnapshot 등 공유 타입 |

### `src/kafka/`

| 파일 | 역할 |
|---|---|
| `consumer.ts` | 서버당 1개 Kafka Consumer. autoCommit:false, pause/resume, 메시지 수신 → Runner submit |
| `offset-tracker.ts` | 파티션별 연속 완료 Offset만 Commit(병렬 완료 순서 대비) |
| `producer.ts` | 결과 이벤트(BLOCKCHAIN_TRANSACTION/job_failed) 발행 + `ensureTopics`(admin) |
| `types.ts` | Kafka 메시지 타입 |

### `src/health/`

| 파일 | 역할 |
|---|---|
| `health-monitor.ts` | 5초 주기 DB/gRPC/Kafka 검사, 3회 연속 실패/성공 판정 |
| `http-server.ts` | `/health/live`, `/health/ready`, `/health/workers`, `/health/dependencies` |

### `src/proof/` (증명 생성 전용, DB/gRPC 의존성 없음)

| 파일 | 역할 |
|---|---|
| `proof-generation.ts` | 콘텐츠/거래 증명 생성(암호화 + fullProve). **Child에서만 로드** |
| `proof.service.ts` | `groth16.fullProve` 호출, 회로 입력 조립, `singleThread` 설정 |
| `types.ts` | `DecryptedTradeOrder` 공유 타입 |

### `src/service/` · `src/repositories/` · `src/grpc/` · `src/crypto/`

| 파일 | 역할 |
|---|---|
| `service/proof.service.ts` | DB/gRPC 함수(save/find/getTradeApproval/verify/decrypt) + 증명 생성 재수출 |
| `repositories/transaction.repository.ts` | 증명 결과 DB 저장 + Outbox(원자적), 작업 조회/선점 |
| `repositories/outbox.repository.ts` | Outbox 레코드 생성 |
| `grpc/market.client.ts` | Market gRPC 클라이언트(getContentRegistrationSource/getTradeApproval) + health check |
| `crypto/*` | BabyJubjub/포세이돈/콘텐츠 암호화/키 래핑 등 암호 원시 연산 |
