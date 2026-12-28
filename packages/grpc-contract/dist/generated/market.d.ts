import { BinaryReader, BinaryWriter } from "@bufbuild/protobuf/wire";
import { type CallOptions, type ChannelCredentials, Client, type ClientOptions, type ClientUnaryCall, type handleUnaryCall, type Metadata, type ServiceError, type UntypedServiceImplementation } from "@grpc/grpc-js";
export declare const protobufPackage = "market";
export interface GetContentRegistrationRequest {
    registrationId: number;
    jobId: string;
}
export interface GetContentRegistrationResponse {
    registrationId: number;
    originalText: string;
    authorPkOwn: string;
}
export interface CompleteContentRegistrationRequest {
    jobId: string;
    registrationId: number;
    /** CT_data 를 각각 32-byte BE 로 연결 (DATA_BLOCK_NUM × 32 bytes) */
    encryptedData: Uint8Array;
    /** dataEncKey를 서버 master key로 암호화한 값 ([IV(12)][authTag(16)][ciphertext(32)]) */
    encryptedDataKey: Uint8Array;
    /** Poseidon 암호화 랜덤값 CT_r (canonical 64-char hex string) */
    ctR: string;
    /** 암호화 포맷 버전 */
    encryptionVersion: number;
    /**
     * ----------------------------------------------------------
     * Poseidon 공개값 (canonical 64-char hex string)
     * ----------------------------------------------------------
     */
    hK: string;
    hData: string;
    hCt: string;
    /** 블록체인 트랜잭션 hash */
    txHash: string;
}
export interface CompleteContentRegistrationResponse {
    success: boolean;
    message: string;
}
export interface GetTradeApprovalRequest {
    purchaseId: number;
    jobId: string;
}
export interface GetTradeApprovalResponse {
    jobId: string;
    purchaseId: number;
    encryptedDataEncKey: Uint8Array;
    price: number;
    /** dec string */
    hK: string;
    /** hex string */
    pkEncCons: string;
    /** hex string */
    pkOwnAuth: string;
}
export interface CompleteTradeApprovalRequest {
    jobId: string;
    tradeId: number;
    /** 블록체인 트랜잭션 hash */
    txHash: string;
}
export interface CompleteTradeApprovalResponse {
    success: boolean;
    message: string;
}
/**
 * 거래 승인 트랜잭션 제출 권한 획득.
 * Transaction Worker가 승인 트랜잭션 전송 직전에 호출한다.
 */
export interface AuthorizeTradeApprovalSubmissionRequest {
    purchaseId: number;
    jobId: string;
}
export interface AuthorizeTradeApprovalSubmissionResponse {
    /** 제출 권한 획득 여부. 취소 요청이 있거나 이미 권한을 획득한 거래는 false. */
    authorized: boolean;
    purchaseId: number;
    message: string;
}
/**
 * Market 서버 Health Check.
 * HealthMonitor가 주기적으로 검사한 최신 상태를 반환한다(요청 시 실제 검사 없음).
 */
export interface HealthCheckRequest {
}
export interface HealthCheckResponse {
    /** 전체 상태 (true = HEALTHY) */
    healthy: boolean;
    /** "HEALTHY" | "UNHEALTHY" */
    status: string;
    /** "HEALTHY" | "UNHEALTHY" | "UNKNOWN" */
    database: string;
    grpcServer: string;
    kafka: string;
    /** epoch ms (string) */
    timestamp: string;
}
export declare const GetContentRegistrationRequest: MessageFns<GetContentRegistrationRequest>;
export declare const GetContentRegistrationResponse: MessageFns<GetContentRegistrationResponse>;
export declare const CompleteContentRegistrationRequest: MessageFns<CompleteContentRegistrationRequest>;
export declare const CompleteContentRegistrationResponse: MessageFns<CompleteContentRegistrationResponse>;
export declare const GetTradeApprovalRequest: MessageFns<GetTradeApprovalRequest>;
export declare const GetTradeApprovalResponse: MessageFns<GetTradeApprovalResponse>;
export declare const CompleteTradeApprovalRequest: MessageFns<CompleteTradeApprovalRequest>;
export declare const CompleteTradeApprovalResponse: MessageFns<CompleteTradeApprovalResponse>;
export declare const AuthorizeTradeApprovalSubmissionRequest: MessageFns<AuthorizeTradeApprovalSubmissionRequest>;
export declare const AuthorizeTradeApprovalSubmissionResponse: MessageFns<AuthorizeTradeApprovalSubmissionResponse>;
export declare const HealthCheckRequest: MessageFns<HealthCheckRequest>;
export declare const HealthCheckResponse: MessageFns<HealthCheckResponse>;
export type MarketServiceService = typeof MarketServiceService;
export declare const MarketServiceService: {
    readonly getContentRegistration: {
        readonly path: "/market.MarketService/GetContentRegistration";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: GetContentRegistrationRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => GetContentRegistrationRequest;
        readonly responseSerialize: (value: GetContentRegistrationResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => GetContentRegistrationResponse;
    };
    readonly completeContentRegistration: {
        readonly path: "/market.MarketService/CompleteContentRegistration";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: CompleteContentRegistrationRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => CompleteContentRegistrationRequest;
        readonly responseSerialize: (value: CompleteContentRegistrationResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => CompleteContentRegistrationResponse;
    };
    readonly getTradeApproval: {
        readonly path: "/market.MarketService/GetTradeApproval";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: GetTradeApprovalRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => GetTradeApprovalRequest;
        readonly responseSerialize: (value: GetTradeApprovalResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => GetTradeApprovalResponse;
    };
    readonly completeTradeApproval: {
        readonly path: "/market.MarketService/CompleteTradeApproval";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: CompleteTradeApprovalRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => CompleteTradeApprovalRequest;
        readonly responseSerialize: (value: CompleteTradeApprovalResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => CompleteTradeApprovalResponse;
    };
    readonly authorizeTradeApprovalSubmission: {
        readonly path: "/market.MarketService/AuthorizeTradeApprovalSubmission";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: AuthorizeTradeApprovalSubmissionRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => AuthorizeTradeApprovalSubmissionRequest;
        readonly responseSerialize: (value: AuthorizeTradeApprovalSubmissionResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => AuthorizeTradeApprovalSubmissionResponse;
    };
    readonly healthCheck: {
        readonly path: "/market.MarketService/HealthCheck";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: HealthCheckRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => HealthCheckRequest;
        readonly responseSerialize: (value: HealthCheckResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => HealthCheckResponse;
    };
};
export interface MarketServiceServer extends UntypedServiceImplementation {
    getContentRegistration: handleUnaryCall<GetContentRegistrationRequest, GetContentRegistrationResponse>;
    completeContentRegistration: handleUnaryCall<CompleteContentRegistrationRequest, CompleteContentRegistrationResponse>;
    getTradeApproval: handleUnaryCall<GetTradeApprovalRequest, GetTradeApprovalResponse>;
    completeTradeApproval: handleUnaryCall<CompleteTradeApprovalRequest, CompleteTradeApprovalResponse>;
    authorizeTradeApprovalSubmission: handleUnaryCall<AuthorizeTradeApprovalSubmissionRequest, AuthorizeTradeApprovalSubmissionResponse>;
    healthCheck: handleUnaryCall<HealthCheckRequest, HealthCheckResponse>;
}
export interface MarketServiceClient extends Client {
    getContentRegistration(request: GetContentRegistrationRequest, callback: (error: ServiceError | null, response: GetContentRegistrationResponse) => void): ClientUnaryCall;
    getContentRegistration(request: GetContentRegistrationRequest, metadata: Metadata, callback: (error: ServiceError | null, response: GetContentRegistrationResponse) => void): ClientUnaryCall;
    getContentRegistration(request: GetContentRegistrationRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: GetContentRegistrationResponse) => void): ClientUnaryCall;
    completeContentRegistration(request: CompleteContentRegistrationRequest, callback: (error: ServiceError | null, response: CompleteContentRegistrationResponse) => void): ClientUnaryCall;
    completeContentRegistration(request: CompleteContentRegistrationRequest, metadata: Metadata, callback: (error: ServiceError | null, response: CompleteContentRegistrationResponse) => void): ClientUnaryCall;
    completeContentRegistration(request: CompleteContentRegistrationRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: CompleteContentRegistrationResponse) => void): ClientUnaryCall;
    getTradeApproval(request: GetTradeApprovalRequest, callback: (error: ServiceError | null, response: GetTradeApprovalResponse) => void): ClientUnaryCall;
    getTradeApproval(request: GetTradeApprovalRequest, metadata: Metadata, callback: (error: ServiceError | null, response: GetTradeApprovalResponse) => void): ClientUnaryCall;
    getTradeApproval(request: GetTradeApprovalRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: GetTradeApprovalResponse) => void): ClientUnaryCall;
    completeTradeApproval(request: CompleteTradeApprovalRequest, callback: (error: ServiceError | null, response: CompleteTradeApprovalResponse) => void): ClientUnaryCall;
    completeTradeApproval(request: CompleteTradeApprovalRequest, metadata: Metadata, callback: (error: ServiceError | null, response: CompleteTradeApprovalResponse) => void): ClientUnaryCall;
    completeTradeApproval(request: CompleteTradeApprovalRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: CompleteTradeApprovalResponse) => void): ClientUnaryCall;
    authorizeTradeApprovalSubmission(request: AuthorizeTradeApprovalSubmissionRequest, callback: (error: ServiceError | null, response: AuthorizeTradeApprovalSubmissionResponse) => void): ClientUnaryCall;
    authorizeTradeApprovalSubmission(request: AuthorizeTradeApprovalSubmissionRequest, metadata: Metadata, callback: (error: ServiceError | null, response: AuthorizeTradeApprovalSubmissionResponse) => void): ClientUnaryCall;
    authorizeTradeApprovalSubmission(request: AuthorizeTradeApprovalSubmissionRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: AuthorizeTradeApprovalSubmissionResponse) => void): ClientUnaryCall;
    healthCheck(request: HealthCheckRequest, callback: (error: ServiceError | null, response: HealthCheckResponse) => void): ClientUnaryCall;
    healthCheck(request: HealthCheckRequest, metadata: Metadata, callback: (error: ServiceError | null, response: HealthCheckResponse) => void): ClientUnaryCall;
    healthCheck(request: HealthCheckRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: HealthCheckResponse) => void): ClientUnaryCall;
}
export declare const MarketServiceClient: {
    new (address: string, credentials: ChannelCredentials, options?: Partial<ClientOptions>): MarketServiceClient;
    service: typeof MarketServiceService;
    serviceName: string;
};
type Builtin = Date | Function | Uint8Array | string | number | boolean | undefined;
export type DeepPartial<T> = T extends Builtin ? T : T extends globalThis.Array<infer U> ? globalThis.Array<DeepPartial<U>> : T extends ReadonlyArray<infer U> ? ReadonlyArray<DeepPartial<U>> : T extends {} ? {
    [K in keyof T]?: DeepPartial<T[K]>;
} : Partial<T>;
type KeysOfUnion<T> = T extends T ? keyof T : never;
export type Exact<P, I extends P> = P extends Builtin ? P : P & {
    [K in keyof P]: Exact<P[K], I[K]>;
} & {
    [K in Exclude<keyof I, KeysOfUnion<P>>]: never;
};
export interface MessageFns<T> {
    encode(message: T, writer?: BinaryWriter): BinaryWriter;
    decode(input: BinaryReader | Uint8Array, length?: number): T;
    fromJSON(object: any): T;
    toJSON(message: T): unknown;
    create<I extends Exact<DeepPartial<T>, I>>(base?: I): T;
    fromPartial<I extends Exact<DeepPartial<T>, I>>(object: I): T;
}
export {};
