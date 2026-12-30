import { encryptContent } from "../crypto/content-encryption.js";
import type { ContentEncryptionResult } from "../crypto/content-encryption.js";
import { PublicKeyEncryption } from "../crypto/encryption.js";
import { generateProofForContentRegistration, generateProofForTradeApprove } from "./proof.service.js";
import type { DecryptedTradeOrder } from "./types.js";

// ============================================================
// Proof 생성 전용 모듈 (WASM/snarkjs).
// DB/gRPC/Kafka 의존성이 없어 Worker Process(child_process)에서 로드된다.
// ============================================================

export interface CreateContentRegistrationProofInput {
    jobId: string;
    registrationId: number;
    originalText: string;
    authorPkOwn: string;
}

export interface ContentRegistrationProofResult {
    proof: string;
    publicSignals: string;
    encryption: ContentEncryptionResult;
}

export async function createContentRegistrationProof(
    input: CreateContentRegistrationProofInput,
): Promise<
    | { success: true; result: ContentRegistrationProofResult }
    | { success: false; reason: string }
> {
    const encryptStart = performance.now();

    // 1. 콘텐츠 암호화
    const encrypted = encryptContent(input.originalText, input.authorPkOwn);
    if (!encrypted.success) {
        return encrypted;
    }

    const encryptDuration = performance.now() - encryptStart;
    console.info(
        `[proof-worker] step=encryptContent status=${encrypted.success ? "completed" : "failed"} durationMs=${encryptDuration.toFixed(2)}`,
    );

    const proofStart = performance.now();
    // 2. ZK Proof 생성
    const proof = await generateProofForContentRegistration(encrypted.result);
    if (!proof.success) {
        return proof;
    }

    const proofDuration = performance.now() - proofStart;
    console.info(
        `[proof-worker] step=generateProof status=${proof.success ? "completed" : "failed"} durationMs=${proofDuration.toFixed(2)} proofType=CONTENT_REGISTRATION`,
    );

    return {
        success: true,
        result: {
            proof: proof.result.proof,
            publicSignals: proof.result.publicSignals,
            encryption: encrypted.result,
        },
    };
}

export interface TradeApproveProofResult {
    proof: string;
    publicSignals: string;
}

export interface TradeApproveProofInput {
    jobId: string;
    buyHistoryId: number;
    cmAuth: string;
    cmSvr: string;
    pkOwnSvr: bigint;
    decrypted: DecryptedTradeOrder;
    dataEncKey: bigint;
}

export async function createTradeApproveProof(
    input: TradeApproveProofInput,
): Promise<
    | { success: true; result: TradeApproveProofResult }
    | { success: false; reason: string }
> {
    const encryptStart = performance.now();

    // 1. data enc key 암호화
    const pubEnc = await PublicKeyEncryption.create();
    const cipher = pubEnc.Enc(input.decrypted.pk_enc_cons, input.dataEncKey);

    const encryptDuration = performance.now() - encryptStart;
    console.info(
        `[proof-worker] step=encryptKey durationMs=${encryptDuration.toFixed(2)}`,
    );

    const proofStart = performance.now();
    const proof = await generateProofForTradeApprove({
        cmAuth: input.cmAuth,
        cmSvr: input.cmSvr,
        pkOwnSvr: input.pkOwnSvr,
        order: input.decrypted,
        cipher,
        dataEncKey: input.dataEncKey,
    });
    if (!proof.success) {
        return proof;
    }

    const proofDuration = performance.now() - proofStart;
    console.info(
        `[proof-worker] step=generateProof status=${proof.success ? "completed" : "failed"} durationMs=${proofDuration.toFixed(2)} proofType=TRADE_APPROVE`,
    );

    return {
        success: true,
        result: proof.result,
    };
}
