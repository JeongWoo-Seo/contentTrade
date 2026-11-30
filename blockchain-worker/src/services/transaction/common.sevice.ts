import {
    signTransaction,
    getPendingNonce,
    estimateGas,
    addGasMargin,
    getEip1559Fee
} from "../../blockchain/blockchain.service.js";
import { getErrorReason, isRetryableRpcError } from "../../utils/blockchain-error.js";
import { sleep } from "../../utils/sleep.js";
import { provider } from "../../blockchain/blockchian.js";
import { type TransactionInput } from "../../blockchain/type.js";
import { contentTradeContract } from "../../blockchain/blockchian.js";

export type SubmitTransactionResult =
    | {
        status: "SUBMITTED";
        txHash: string;
        nonce: number;
    }
    | {
        status: "FAILED";
        reason: string;
    }
    | {
        status: "UNKNOWN";
        txHash: string;
        nonce: number;
        reason: string;
    };

export interface SignedTransaction {
    signedTx: string;
    txHash: string;
}

const MAX_BROADCAST_ATTEMPTS = 5;
const INITIAL_RETRY_DELAY = 1_000;
const MAX_RETRY_DELAY = 8_000;

// ============================================================
// TX 존재 확인
// ============================================================

async function findTransaction(
    txHash: string,
): Promise<boolean> {
    try {
        const tx = await getTransaction(txHash);

        return tx !== null;
    } catch {
        // RPC 오류가 발생하면 존재하지 않는다고 단정하지 않는다.
        return false;
    }
}

// ============================================================
// TX 제출
// ============================================================

export async function submitTransaction(
    transaction: TransactionInput,
): Promise<SubmitTransactionResult> {

    // ============================================================
    // 1. TX 서명
    // ============================================================

    let signed: SignedTransaction;

    try {
        signed = await signTransaction(transaction);
    } catch (error) {
        return {
            status: "FAILED",
            reason: `Transaction signing failed: ${getErrorReason(error)}`,
        };
    }

    const { signedTx, txHash } = signed;
    const nonce = transaction.nonce;

    // ============================================================
    // 2. 기존 TX 존재 확인
    // ============================================================

    if (await findTransaction(txHash)) {
        return {
            status: "SUBMITTED",
            txHash,
            nonce,
        };
    }

    // ============================================================
    // 3. TX 전송 및 재시도
    // ============================================================

    for (
        let attempt = 1;
        attempt <= MAX_BROADCAST_ATTEMPTS;
        attempt++
    ) {
        try {
            console.info(
                `[transaction-worker] operation=broadcastTransaction ` +
                `attempt=${attempt} txHash=${txHash}`,
            );

            // 동일한 signedTx를 재사용
            const response = await broadcastTransaction(signedTx);

            // 전송 성공
            console.info(
                `[transaction-worker] operation=broadcastTransaction ` +
                `status=success txHash=${txHash}`,
            );

            return {
                status: "SUBMITTED",
                txHash: response?.hash ?? txHash,
                nonce: response?.nonce ?? nonce,
            };

        } catch (error) {

            const reason = getErrorReason(error);

            console.warn(
                `[transaction-worker] operation=broadcastTransaction ` +
                `status=error attempt=${attempt} txHash=${txHash} reason=${reason}`,
            );

            // ========================================================
            // 4. 전송 오류 발생 후 TX 존재 여부 확인
            // ========================================================

            if (await findTransaction(txHash)) {
                console.info(
                    `[transaction-worker] operation=checkTransaction ` +
                    `status=found txHash=${txHash}`,
                );

                return {
                    status: "SUBMITTED",
                    txHash,
                    nonce,
                };
            }

            // 이미 노드가 해당 TX를 알고 있는 경우
            if (isAlreadyKnownError(error)) {
                return {
                    status: "SUBMITTED",
                    txHash,
                    nonce,
                };
            }

            // ========================================================
            // 5. 명확한 TX 거절
            // ========================================================

            if (isDefinitiveBroadcastRejection(error)) {
                return {
                    status: "FAILED",
                    reason,
                };
            }

            // ========================================================
            // 6. RPC 오류 재시도
            // ========================================================

            if (isRetryableRpcError(error)) {

                if (attempt < MAX_BROADCAST_ATTEMPTS) {
                    const delay = Math.min(
                        INITIAL_RETRY_DELAY * 2 ** (attempt - 1),
                        MAX_RETRY_DELAY,
                    );

                    await sleep(delay);
                    continue;
                }
            }

            // ========================================================
            // 7. 전송 여부 확인 불가능
            // ========================================================

            return {
                status: "UNKNOWN",
                txHash,
                nonce,
                reason,
            };
        }
    }

    // 모든 재시도 종료
    return {
        status: "UNKNOWN",
        txHash,
        nonce,
        reason: "Maximum broadcast attempts exceeded",
    };
}

async function broadcastTransaction(
    signedTx: string,
) {
    return provider.broadcastTransaction(signedTx);
}

async function getTransaction(
    txHash: string,
) {
    return provider.getTransaction(txHash);
}

function isAlreadyKnownError(error: unknown): boolean {
    const reason = getErrorReason(error).toLowerCase();

    return (
        reason.includes("already known") ||
        reason.includes("known transaction")
    );
}

function isDefinitiveBroadcastRejection(
    error: unknown,
): boolean {
    const reason = getErrorReason(error).toLowerCase();

    return [
        "insufficient funds",
        "invalid sender",
        "invalid signature",
        "intrinsic gas too low",
        "exceeds block gas limit",
        "invalid chain id",
    ].some((message) => reason.includes(message));
}

export async function buildTransaction(
    job: {
        jobId: string;
        proof: string;
        publicSignals: string;
    },
    transactiontype: string
): Promise<TransactionInput> {
    // ============================================================
    // 1. Network & Nonce
    // ============================================================

    const network = await provider.getNetwork();
    const chainId = network.chainId;

    const nonce = await getPendingNonce();

    // ============================================================
    // 2. Calldata
    // ============================================================

    const proof = JSON.parse(job.proof);
    const publicSignals = JSON.parse(job.publicSignals);

    const a = [
        proof.pi_a[0],
        proof.pi_a[1],
    ];

    const b = [
        [proof.pi_b[0][1], proof.pi_b[0][0]],
        [proof.pi_b[1][1], proof.pi_b[1][0]],
    ];

    const c = [
        proof.pi_c[0],
        proof.pi_c[1],
    ];

    const data = contentTradeContract.interface.encodeFunctionData(
        transactiontype,
        [a, b, c, publicSignals],
    );

    // ============================================================
    // 3. Gas 예상
    // ============================================================

    const estimatedGas = await estimateGas({
        to: contentTradeContract.target as string,
        data,
        value: 0n,
    });

    const gasLimit = addGasMargin(estimatedGas, 20);

    // ============================================================
    // 4. Fee
    // ============================================================

    const {
        maxFeePerGas,
        maxPriorityFeePerGas,
    } = await getEip1559Fee();

    // ============================================================
    // 5. Transaction 조합
    // ============================================================

    return {
        to: contentTradeContract.target as string,
        data,
        nonce,
        chainId,
        gasLimit,
        maxFeePerGas,
        maxPriorityFeePerGas,
        value: 0n,
    };
}