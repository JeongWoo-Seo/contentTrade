import { BinaryReader, BinaryWriter } from "@bufbuild/protobuf/wire";
import { type CallOptions, type ChannelCredentials, Client, type ClientOptions, type ClientUnaryCall, type handleUnaryCall, type Metadata, type ServiceError, type UntypedServiceImplementation } from "@grpc/grpc-js";
export declare const protobufPackage = "blockchain";
export interface SubmitContentRegistrationProofRequest {
    jobId: string;
    registrationId: number;
    proof: string;
    /** ZK circuit public inputs */
    publicSignals: string[];
    encryptedData: string;
    dataIv: string;
    encryptedDataKey: string;
    keyIv: string;
    keyAuthTag: string;
    encryptionVersion: number;
    keyHash: string;
    encryptedDataHash: string;
    contentHash: string;
}
export interface SubmitContentRegistrationProofResponse {
    success: boolean;
    message: string;
}
export interface SubmitTradeApprovalProofRequest {
    jobId: string;
    purchaseId: number;
    proof: string;
    /** ZK circuit public inputs */
    publicSignals: string[];
}
export interface SubmitTradeApprovalProofResponse {
    success: boolean;
    message: string;
}
export declare const SubmitContentRegistrationProofRequest: MessageFns<SubmitContentRegistrationProofRequest>;
export declare const SubmitContentRegistrationProofResponse: MessageFns<SubmitContentRegistrationProofResponse>;
export declare const SubmitTradeApprovalProofRequest: MessageFns<SubmitTradeApprovalProofRequest>;
export declare const SubmitTradeApprovalProofResponse: MessageFns<SubmitTradeApprovalProofResponse>;
export type BlockchainServiceService = typeof BlockchainServiceService;
export declare const BlockchainServiceService: {
    /**
     * --------------------------------------------------------
     * 소설 등록 Proof + 암호화 데이터 전달
     * --------------------------------------------------------
     */
    readonly submitContentRegistrationProof: {
        readonly path: "/blockchain.BlockchainService/SubmitContentRegistrationProof";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: SubmitContentRegistrationProofRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => SubmitContentRegistrationProofRequest;
        readonly responseSerialize: (value: SubmitContentRegistrationProofResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => SubmitContentRegistrationProofResponse;
    };
    /**
     * --------------------------------------------------------
     * 거래 승인 Proof 전달
     * --------------------------------------------------------
     */
    readonly submitTradeApprovalProof: {
        readonly path: "/blockchain.BlockchainService/SubmitTradeApprovalProof";
        readonly requestStream: false;
        readonly responseStream: false;
        readonly requestSerialize: (value: SubmitTradeApprovalProofRequest) => Buffer;
        readonly requestDeserialize: (value: Buffer) => SubmitTradeApprovalProofRequest;
        readonly responseSerialize: (value: SubmitTradeApprovalProofResponse) => Buffer;
        readonly responseDeserialize: (value: Buffer) => SubmitTradeApprovalProofResponse;
    };
};
export interface BlockchainServiceServer extends UntypedServiceImplementation {
    /**
     * --------------------------------------------------------
     * 소설 등록 Proof + 암호화 데이터 전달
     * --------------------------------------------------------
     */
    submitContentRegistrationProof: handleUnaryCall<SubmitContentRegistrationProofRequest, SubmitContentRegistrationProofResponse>;
    /**
     * --------------------------------------------------------
     * 거래 승인 Proof 전달
     * --------------------------------------------------------
     */
    submitTradeApprovalProof: handleUnaryCall<SubmitTradeApprovalProofRequest, SubmitTradeApprovalProofResponse>;
}
export interface BlockchainServiceClient extends Client {
    /**
     * --------------------------------------------------------
     * 소설 등록 Proof + 암호화 데이터 전달
     * --------------------------------------------------------
     */
    submitContentRegistrationProof(request: SubmitContentRegistrationProofRequest, callback: (error: ServiceError | null, response: SubmitContentRegistrationProofResponse) => void): ClientUnaryCall;
    submitContentRegistrationProof(request: SubmitContentRegistrationProofRequest, metadata: Metadata, callback: (error: ServiceError | null, response: SubmitContentRegistrationProofResponse) => void): ClientUnaryCall;
    submitContentRegistrationProof(request: SubmitContentRegistrationProofRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: SubmitContentRegistrationProofResponse) => void): ClientUnaryCall;
    /**
     * --------------------------------------------------------
     * 거래 승인 Proof 전달
     * --------------------------------------------------------
     */
    submitTradeApprovalProof(request: SubmitTradeApprovalProofRequest, callback: (error: ServiceError | null, response: SubmitTradeApprovalProofResponse) => void): ClientUnaryCall;
    submitTradeApprovalProof(request: SubmitTradeApprovalProofRequest, metadata: Metadata, callback: (error: ServiceError | null, response: SubmitTradeApprovalProofResponse) => void): ClientUnaryCall;
    submitTradeApprovalProof(request: SubmitTradeApprovalProofRequest, metadata: Metadata, options: Partial<CallOptions>, callback: (error: ServiceError | null, response: SubmitTradeApprovalProofResponse) => void): ClientUnaryCall;
}
export declare const BlockchainServiceClient: {
    new (address: string, credentials: ChannelCredentials, options?: Partial<ClientOptions>): BlockchainServiceClient;
    service: typeof BlockchainServiceService;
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
