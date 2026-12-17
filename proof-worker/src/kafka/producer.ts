import { Kafka } from "kafkajs";
import type { BlockchainTransactionMessage, JobFailedMessage } from "./types.js";
import { env } from "../config/env.js";
import os from "node:os";

const kafka = new Kafka({
  clientId: `${env.kafkaClientIdPrefix}-${os.hostname()}-producer`,
  brokers: env.kafkaBrokers,
});

const producer = kafka.producer();

// Kafka 이벤트 로깅 (REQUEST_TIMEOUT/CONNECT/DISCONNECT 원인 추적용)
producer.on("producer.connect", (event) => {
  console.log("[proof-worker] Kafka producer CONNECT:", event);
});
producer.on("producer.disconnect", (event) => {
  console.log("[proof-worker] Kafka producer DISCONNECT:", event);
});
producer.on("producer.network.request_timeout", (event) => {
  console.warn("[proof-worker] Kafka producer REQUEST_TIMEOUT:", event);
});

export async function connectProducer(): Promise<void> {
  await producer.connect();
  console.log("[proof-worker] Kafka producer connected");
}

export async function disconnectProducer(): Promise<void> {
  await producer.disconnect();
}

/**
 * topic으로 메시지를 발행한다. value는 JSON 직렬화한다.
 * key는 jobId로 지정해 같은 job의 메시지가 같은 partition에 배치되도록 한다.
 */
export async function sendMessage(
  topic: string,
  key: string,
  message: unknown,
): Promise<void> {
  await producer.send({
    topic,
    messages: [{ key, value: JSON.stringify(message) }],
  });
}

export async function sendProofFailed(message: JobFailedMessage): Promise<void> {
  await sendMessage(env.kafkaFailureTopic, message.jobId, message);
}

export async function sendBlockchainTransaction(
  message: BlockchainTransactionMessage,
): Promise<void> {
  await sendMessage(env.kafkaTransactionTopic, message.jobId, message);
}

/**
 * Kafka topic을 미리 생성한다(partition 수 지정).
 * - 이미 존재하는 topic(TOPIC_ALREADY_EXISTS)은 정상 처리한다.
 * - fetchTopicMetadata로 실제 존재 여부를 확인하고, 목표 partition 수보다 부족하면 확장한다.
 * - topic 생성/검증에 실패하면 throw하여 WorkerManager/Consumer가 시작되지 않도록 한다.
 */
export async function ensureTopics(
  topics: Array<{ topic: string; numPartitions: number }>,
): Promise<void> {
  const admin = kafka.admin();

  await admin.connect();

  try {
    // 1. Topic 생성 (이미 존재하면 정상 처리)
    try {
      const created = await admin.createTopics({
        topics,
        waitForLeaders: true,
      });

      if (created) {
        console.log("[proof-worker] topics created successfully");
      } else {
        console.log("[proof-worker] topics already exist");
      }
    } catch (error) {
      if (isTopicAlreadyExistsError(error)) {
        console.log("[proof-worker] createTopics skipped (topics already exist)");
      } else {
        logKafkaError("[proof-worker] createTopics failed", error);
        throw error;
      }
    }

    // 2. Topic 존재 확인 + 파티션 수 검증/확장
    for (const topic of topics) {
      const metadata = await admin.fetchTopicMetadata({
        topics: [topic.topic],
      });

      const topicMeta = metadata.topics.find((item) => item.name === topic.topic);
      const currentPartitions = topicMeta?.partitions.length ?? 0;

      if (currentPartitions === 0) {
        console.error(`[proof-worker] topic "${topic.topic}" was not created`);
        throw new Error(`Kafka topic unavailable: ${topic.topic}`);
      }

      if (currentPartitions < topic.numPartitions) {
        console.log(
          `[proof-worker] increasing partitions for "${topic.topic}": ` +
          `${currentPartitions} -> ${topic.numPartitions}`,
        );
        await admin.createPartitions({
          topicPartitions: [
            {
              topic: topic.topic,
              count: topic.numPartitions,
            },
          ],
        });
      }
    }

    // 3. 모든 Topic 확인 + 파티션 검증 완료 후에만 성공 로그
    console.log(`[proof-worker] ensured topics: ${topics.map((t) => t.topic).join(", ")}`);
  } finally {
    await admin.disconnect().catch((error: unknown) => {
      console.error("[proof-worker] Kafka admin disconnect failed:", error);
    });
  }
}

/**
 * Topic이 이미 존재하는 경우(TOPIC_ALREADY_EXISTS)인지 확인한다.
 */
function isTopicAlreadyExistsError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const e = error as { type?: string; errors?: Array<{ type?: string }> };

  return (
    e.type === "TOPIC_ALREADY_EXISTS" ||
    (Array.isArray(e.errors) &&
      e.errors.length > 0 &&
      e.errors.every((err) => err?.type === "TOPIC_ALREADY_EXISTS"))
  );
}

/**
 * Kafka 오류 정보(name/message/code/type)를 출력한다.
 */
function logKafkaError(message: string, error: unknown) {
  if (error instanceof Error) {
    console.error(message, {
      name: error.name,
      message: error.message,
      stack: error.stack,
      type: (error as any).type,
      code: (error as any).code,
      retriable: (error as any).retriable,
    });
  } else {
    console.error(message, error);
  }
}