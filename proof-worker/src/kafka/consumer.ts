import { Kafka, type Consumer, type EachMessagePayload } from "kafkajs";
import { env } from "../config/env.js";
import type { ProofRequestedMessage } from "./types.js";

export interface ServerConsumerHandle {
  commitOffsets(topic: string, partition: number, offset: number): Promise<void>;
  pausePartition(partition: number): Promise<void>;
  resumePartition(partition: number): Promise<void>;
  pauseAll(): Promise<void>;
  resumeAll(): Promise<void>;
  stop(): Promise<void>;
  isConnected(): boolean;
  isRebalancing(): boolean;
}

export interface ServerConsumerOptions {
  clientId: string;
  topic: string;
  groupId: string;
  onMessage: (
    message: ProofRequestedMessage,
    topic: string,
    partition: number,
    offset: string,
  ) => Promise<void>;
  shouldRun: () => boolean;
  onRebalancing: (rebalancing: boolean) => void;
}

/**
 * 서버당 하나만 실행되는 Kafka Consumer.
 * 메시지를 수신하여 Scheduler(Worker Pool)에 전달하고, 명시적 Offset Commit과
 * Backpressure(Pause/Resume)을 관리한다.
 */
export async function startServerConsumer(
  options: ServerConsumerOptions,
): Promise<ServerConsumerHandle> {
  const kafka = new Kafka({
    clientId: options.clientId,
    brokers: env.kafkaBrokers,
  });

  const consumer: Consumer = kafka.consumer({
    groupId: options.groupId,
    allowAutoTopicCreation: false,
  });

  // Kafka 이벤트 로깅 (연결/해제/재연결 상태 추적용)
  consumer.on("consumer.connect", (event) => {
    console.log(`[proof-worker] consumer(${options.clientId}) CONNECT:`, event);
  });
  consumer.on("consumer.disconnect", (event) => {
    console.log(`[proof-worker] consumer(${options.clientId}) DISCONNECT:`, event);
  });
  consumer.on("consumer.crash", (event) => {
    console.error(
      `[proof-worker] consumer(${options.clientId}) CRASH: ` +
        `groupId=${event.payload.groupId} restart=${event.payload.restart}`,
      event.payload.error,
    );
  });
  consumer.on("consumer.network.request_timeout", (event) => {
    console.warn(`[proof-worker] consumer(${options.clientId}) REQUEST_TIMEOUT:`, event);
  });

  let rebalancing = false;

  // Rebalance 감지: 시작 시 신규 수신 중단, 종료 시 재개.
  consumer.on("consumer.rebalancing", () => {
    rebalancing = true;
    options.onRebalancing(true);
    console.log("[proof-worker] consumer rebalancing — 신규 수신 중단");
  });
  // Rebalance 종료 = 그룹 재합류(group_join) 완료 시점.
  consumer.on("consumer.group_join", () => {
    rebalancing = false;
    options.onRebalancing(false);
    console.log("[proof-worker] consumer group_join — 수신 재개");
  });

  let connected = false;

  await consumer.connect();
  connected = true;

  await consumer.subscribe({ topic: options.topic, fromBeginning: false });

  await consumer.run({
    autoCommit: false,
    eachMessage: async (payload: EachMessagePayload) => {
      if (!options.shouldRun() || rebalancing) {
        return; // rebalance 중 → 메시지 스킵 (미커밋 → 재전달)
      }

      const offset = payload.message.offset;

      // 빈 메시지 / 파싱 불가 메시지는 재처리 불가 → 바로 Commit
      if (!payload.message.value) {
        await commitRaw(payload.topic, payload.partition, Number(offset) + 1);
        return;
      }

      let message: ProofRequestedMessage;
      try {
        message = JSON.parse(payload.message.value.toString()) as ProofRequestedMessage;
      } catch (error) {
        console.error(
          `[proof-worker] invalid proof_requested message (partition=${payload.partition} offset=${offset}):`,
          error,
        );
        await commitRaw(payload.topic, payload.partition, Number(offset) + 1);
        return;
      }

      // Runner가 수락할 때까지 대기 (슬롯이 가득 차면 Manager가 재시도)
      await options.onMessage(message, payload.topic, payload.partition, offset);
    },
  });

  async function commitRaw(topic: string, partition: number, offset: number): Promise<void> {
    try {
      await consumer.commitOffsets([
        { topic, partition, offset: String(offset) },
      ]);
    } catch (error) {
      console.error(`[proof-worker] commit failed (partition=${partition} offset=${offset}):`, error);
    }
  }

  return {
    async commitOffsets(topic: string, partition: number, offset: number): Promise<void> {
      await commitRaw(topic, partition, offset);
    },
    async pausePartition(partition: number): Promise<void> {
      await consumer.pause([{ topic: options.topic, partitions: [partition] }]);
    },
    async resumePartition(partition: number): Promise<void> {
      await consumer.resume([{ topic: options.topic, partitions: [partition] }]);
    },
    async pauseAll(): Promise<void> {
      await consumer.pause([{ topic: options.topic }]);
    },
    async resumeAll(): Promise<void> {
      await consumer.resume([{ topic: options.topic }]);
    },
    async stop(): Promise<void> {
      if (connected) {
        await consumer.disconnect();
        connected = false;
      }
    },
    isConnected(): boolean {
      return connected;
    },
    isRebalancing(): boolean {
      return rebalancing;
    },
  };
}
