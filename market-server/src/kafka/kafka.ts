import { Kafka, logLevel } from "kafkajs";
import { env } from "../config/env.js";

// Kafka 브로커/로그 설정을 한 곳에서 통일한다.
// Producer/Consumer는 clientId만 다르게 지정해 인스턴스를 생성한다.
export function createKafka(clientId: string): Kafka {
  return new Kafka({
    clientId,
    brokers: env.kafkaBrokers,
    logLevel: logLevel.INFO,
  });
}

// Producer가 사용하는 공유 Kafka 인스턴스
export const kafka = createKafka(env.kafkaServerIdPrefix);