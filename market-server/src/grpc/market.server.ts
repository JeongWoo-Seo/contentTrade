import grpc from "@grpc/grpc-js";
import { Market } from "@content-trade/grpc-contract";
import { novelService } from "../services/novel.service.js"
import { ApiError } from "../utils/errors.js";
import { healthService } from "../health/index.js";


export function createGrpcServer() {
    const server = new grpc.Server();

    server.addService(
        Market.MarketServiceService,
        {
            getContentRegistration: async (
                call: { request: Market.GetContentRegistrationRequest },
                callback: grpc.sendUnaryData<Market.GetContentRegistrationResponse>
            ) => {
                try {
                    const { registrationId, jobId } = call.request;

                    console.log(
                        `[market-server] `,
                        `GetContentRegistration`,
                        `registrationId=${registrationId}`,
                        `jobId=${jobId}`
                    );

                    const registration = await novelService.getRegistrationSource(registrationId);
                    if (!registration) {
                        return callback({
                            code: grpc.status.FAILED_PRECONDITION,
                            message: "Content registration source not found",
                        });
                    }

                    return callback(null, {
                        registrationId: registration.registrationId,
                        originalText: registration.originalText,
                        authorPkOwn: registration.authorPkOwn
                    });

                } catch (error) {
                    console.error(error);

                    return callback({
                        code: grpc.status.INTERNAL,
                        message: "Internal server error",
                    });
                }
            },

            completeContentRegistration: async (
                call: { request: Market.CompleteContentRegistrationRequest },
                callback: grpc.sendUnaryData<Market.CompleteContentRegistrationResponse>
            ) => {
                try {
                    const {
                        jobId,
                        registrationId,
                        encryptedData,
                        encryptedDataKey,
                        ctR,
                        encryptionVersion,
                        hK,
                        hData,
                        hCt,
                        txHash,
                    } = call.request;

                    console.log(
                        `[market-server] `,
                        `CompleteContentRegistration`,
                        `jobId=${jobId}`,
                        `registrationId=${registrationId}`
                    );

                    await novelService.completeRegistration({
                        registrationId,
                        encryptedData,
                        encryptedDataKey,
                        ctR,
                        encryptionVersion,
                        hK,
                        hData,
                        hCt,
                        txHash
                    });

                    return callback(null, {
                        success: true,
                        message: "Content registration completed",
                    });

                } catch (error) {
                    console.error(error);

                    return callback({
                        code: grpc.status.INTERNAL,
                        message: error instanceof Error ? error.message : "Internal server error",
                    });
                }
            },

            getTradeApproval: async (
                call: { request: Market.GetTradeApprovalRequest },
                callback: grpc.sendUnaryData<Market.GetTradeApprovalResponse>
            ) => {
                try {
                    const { jobId, purchaseId } = call.request;

                    console.log(
                        `[market-server] `,
                        `GetTradeApproval`,
                        `purchaseId=${purchaseId}`,
                        `jobId=${jobId}`
                    );

                    const data = await novelService.getTradeApproval(purchaseId);

                    return callback(null, {
                        jobId,
                        purchaseId,
                        encryptedDataEncKey: data.encryptedDataEncKey,
                        price: data.price,
                        hK: data.hK,
                        pkEncCons: data.pkEncCons,
                        pkOwnAuth: data.pkOwnAuth
                    });

                } catch (error) {
                    console.error(error);

                    return callback({
                        code: grpc.status.INTERNAL,
                        message: error instanceof Error ? error.message : "Internal server error",
                    });
                }
            },

            authorizeTradeApprovalSubmission: async (
                call: { request: Market.AuthorizeTradeApprovalSubmissionRequest },
                callback: grpc.sendUnaryData<Market.AuthorizeTradeApprovalSubmissionResponse>
            ) => {
                try {
                    const { purchaseId, jobId } = call.request;

                    console.log(
                        `[market-server] `,
                        `AuthorizeTradeApprovalSubmission`,
                        `purchaseId=${purchaseId}`,
                        `jobId=${jobId}`
                    );

                    const result = await novelService.authorizeTradeApprovalSubmission(purchaseId);

                    return callback(null, {
                        authorized: result.authorized,
                        purchaseId: result.purchaseId,
                        message: result.message,
                    });

                } catch (error) {
                    console.error(error);

                    if (error instanceof ApiError) {
                        let code: grpc.status;

                        if (error.status === 400) {
                            code = grpc.status.INVALID_ARGUMENT;
                        } else if (error.status === 404) {
                            code = grpc.status.NOT_FOUND;
                        } else {
                            code = grpc.status.INTERNAL;
                        }

                        return callback({
                            code,
                            message: error.message,
                        });
                    }

                    return callback({
                        code: grpc.status.INTERNAL,
                        message:
                            error instanceof Error
                                ? error.message
                                : "Internal server error",
                    });
                }
            },

            healthCheck: (
                _call: { request: Market.HealthCheckRequest },
                callback: grpc.sendUnaryData<Market.HealthCheckResponse>
            ) => {
                // HealthMonitor가 캐시한 최신 상태만 반환 (요청 시 실제 검사 없음)
                return callback(null, healthService.getGrpcHealthPayload());
            }
        },
    );

    return server;
}