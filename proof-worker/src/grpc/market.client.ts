import { grpc, Market } from "@content-trade/grpc-contract";
import { env } from "../config/env.js";

const client = new Market.MarketServiceClient(
  env.marketGrpcHost,
  grpc.credentials.createInsecure(),
);

export function getContentRegistrationSource(
  registrationId: number,
  jobId: string,
): Promise<Market.GetContentRegistrationResponse> {
  return new Promise((resolve, reject) => {
    client.getContentRegistration({ registrationId, jobId }, (error, response) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(response);
    });
  });
}

export function getTradeApproval(
  purchaseId: number,
  jobId: string,
): Promise<Market.GetTradeApprovalResponse> {
  return new Promise((resolve, reject) => {
    client.getTradeApproval({purchaseId, jobId }, (error, respense) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(respense);
    });
  });
}

export function closeMarketClient(): void {
  client.close();
}

/**
 * Market Health RPC를 호출해 상태를 확인한다(timeout/deadline 적용).
 * Market HealthMonitor가 캐시한 최신 상태를 반환하므로 요청마다 DB/Kafka에 부하를 주지 않는다.
 */
export async function checkMarketGrpcHealth(): Promise<boolean> {
  try {
    const deadline = new Date();
    deadline.setSeconds(deadline.getSeconds() + 5);

    const response = await new Promise<Market.HealthCheckResponse>((resolve, reject) => {
      client.healthCheck({}, new grpc.Metadata(), { deadline }, (error, response) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(response);
      });
    });

    return response.healthy === true;
  } catch {
    return false;
  }
}
