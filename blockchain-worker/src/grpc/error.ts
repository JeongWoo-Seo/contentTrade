import * as grpc from "@grpc/grpc-js";

export function isGrpcError(
    error: unknown,
): error is grpc.ServiceError {
    return (
        error instanceof Error &&
        "code" in error &&
        typeof error.code === "number" &&
        "details" in error &&
        typeof error.details === "string"
    );
}