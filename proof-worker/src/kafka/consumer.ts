import { Kafka, type Consumer } from "kafkajs";
import { env } from "../config/env.js";

// worker별로 고유한 clientId를 갖는 Kafka Consumer를 생성한다.
// 모든 worker는 동일한 Consumer Group(groupId)을 사용한다.
export function createConsumer(clientId: string): Consumer {
  const kafka = new Kafka({
    clientId,
    brokers: env.kafkaBrokers,
  });

  const consumer = kafka.consumer({
    groupId: env.kafkaGroupId,
  });

  // Kafka 이벤트 로깅 (REQUEST_TIMEOUT/CONNECT/DISCONNECT/CRASH 원인 추적용)
  consumer.on("consumer.connect", (event) => {
    console.log(`[proof-worker] consumer(${clientId}) CONNECT:`, event);
  });
  consumer.on("consumer.disconnect", (event) => {
    console.log(`[proof-worker] consumer(${clientId}) DISCONNECT:`, event);
  });
  consumer.on("consumer.crash", (event) => {
    console.error(
      `[proof-worker] consumer(${clientId}) CRASH: ` +
        `groupId=${event.payload.groupId} restart=${event.payload.restart}`,
      event.payload.error,
    );
  });
  consumer.on("consumer.network.request_timeout", (event) => {
    console.warn(`[proof-worker] consumer(${clientId}) REQUEST_TIMEOUT:`, event);
  });

  return consumer;
}
