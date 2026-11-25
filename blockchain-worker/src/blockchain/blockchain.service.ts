import { ethers, ZeroAddress } from "ethers";
import { provider, wallet, contentTradeContract } from "./blockchian.js";
import { TransactionInput, SignedTransaction, Eip1559Fee, ReceiptCheckResult, Groth16Proof, PurchaseReceiptCheckResult } from "./type.js";

export async function getPendingNonce(): Promise<number> {
  return provider.getTransactionCount(
    wallet.address,
    "pending",
  );
}

export async function signTransaction(
  transaction: TransactionInput,
): Promise<SignedTransaction> {
  const signedTx = await wallet.signTransaction(transaction);
  const txHash = ethers.keccak256(signedTx);
  return {
    signedTx,
    txHash,
  };
}

export async function broadcastTransaction(
  signedTx: string,
): Promise<void> {
  await provider.broadcastTransaction(signedTx);
}

export async function getTransaction(
  txHash: string,
): Promise<ethers.TransactionResponse | null> {
  return provider.getTransaction(txHash);
}

export async function getTransactionReceipt(
  txHash: string,
): Promise<ethers.TransactionReceipt | null> {
  return provider.getTransactionReceipt(txHash);
}

export async function simulateRegisterContent(
  proof: string,
  publicSignals: string,
): Promise<void> {
  const parsedProof = JSON.parse(proof) as Groth16Proof;

  let parsedPublicSignals: unknown = JSON.parse(publicSignals);

  // 이중 직렬화된 경우 한 번 더 파싱
  if (typeof parsedPublicSignals === "string") {
    parsedPublicSignals = JSON.parse(parsedPublicSignals);
  }

  if (
    !Array.isArray(parsedPublicSignals) || parsedPublicSignals.length !== 4 ||
    !parsedPublicSignals.every((signal) => typeof signal === "string")) {
    throw new Error(
      `Expected 4 public signals, got ${Array.isArray(parsedPublicSignals)
        ? parsedPublicSignals.length
        : typeof parsedPublicSignals
      }`,
    );
  }

  const a: [string, string] = [
    parsedProof.pi_a[0],
    parsedProof.pi_a[1],
  ];

  // snarkjs의 pi_b 좌표는 Solidity pairing 입력에 맞게 순서를 바꿉니다.
  const b: [[string, string], [string, string]] = [
    [parsedProof.pi_b[0][1], parsedProof.pi_b[0][0]],
    [parsedProof.pi_b[1][1], parsedProof.pi_b[1][0]],
  ];

  const c: [string, string] = [
    parsedProof.pi_c[0],
    parsedProof.pi_c[1],
  ];

  await contentTradeContract.registerContent.staticCall(
    a,
    b,
    c,
    parsedPublicSignals,
  );
}

export async function simulateTradeApproval(
  proof: string,
  publicSignals: string,
): Promise<void> {
  const parsedProof = JSON.parse(proof) as Groth16Proof;

  let parsedPublicSignals: unknown = JSON.parse(publicSignals);

  // 이중 직렬화된 경우 한 번 더 파싱
  if (typeof parsedPublicSignals === "string") {
    parsedPublicSignals = JSON.parse(parsedPublicSignals);
  }

  if (
    !Array.isArray(parsedPublicSignals) || parsedPublicSignals.length !== 6 ||
    !parsedPublicSignals.every((signal) => typeof signal === "string")) {
    throw new Error(
      `Expected 4 public signals, got ${Array.isArray(parsedPublicSignals)
        ? parsedPublicSignals.length
        : typeof parsedPublicSignals
      }`,
    );
  }

  const a: [string, string] = [
    parsedProof.pi_a[0],
    parsedProof.pi_a[1],
  ];

  // snarkjs의 pi_b 좌표는 Solidity pairing 입력에 맞게 순서를 바꿉니다.
  const b: [[string, string], [string, string]] = [
    [parsedProof.pi_b[0][1], parsedProof.pi_b[0][0]],
    [parsedProof.pi_b[1][1], parsedProof.pi_b[1][0]],
  ];

  const c: [string, string] = [
    parsedProof.pi_c[0],
    parsedProof.pi_c[1],
  ];

  await contentTradeContract.approveTrade.staticCall(
    proof,
    publicSignals,
  );
}



export async function getEip1559Fee(): Promise<Eip1559Fee> {
  const feeData = await provider.getFeeData();
  if (feeData.maxFeePerGas === null || feeData.maxPriorityFeePerGas === null
  ) {
    throw new Error("EIP-1559 fee data is unavailable");
  }
  return {
    maxFeePerGas: feeData.maxFeePerGas,
    maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
  };
}

export async function estimateGas(
  transaction: {
    to: string;
    data: string;
    value?: bigint;
  },
): Promise<bigint> {
  return provider.estimateGas({
    from: wallet.address,
    to: transaction.to,
    data: transaction.data,
    value: transaction.value ?? 0n,
  });
}

export function addGasMargin(
  gas: bigint,
  percentage = 20,
): bigint {
  return (gas * BigInt(100 + percentage)) / 100n;
}



/**
 * Content Registration 트랜잭션 receipt 확인
 */
export async function checkContentRegistrationReceipt(
  txHash: string,
): Promise<ReceiptCheckResult> {
  return checkTransactionReceipt(txHash);
}

/**
 * Trade Approval 트랜잭션 receipt 확인
 */
export async function checkTradeApprovalReceipt(
  txHash: string,
): Promise<ReceiptCheckResult> {
  return checkTransactionReceipt(txHash);
}

/**
 * User Registration(회원가입) 트랜잭션 receipt 확인
 */

export async function checkAccountRegistrationReceipt(
  txHash: string,
  addr: string,
): Promise<ReceiptCheckResult> {
  // 1. 트랜잭션 Receipt 확인
  const receipt = await provider.getTransactionReceipt(txHash);

  if (!receipt) {
    return {
      status: "PENDING",
      txHash,
      reason: null,
    };
  }

  // 2. EVM 실행 실패 확인
  if (receipt.status !== 1) {
    return {
      status: "FAILED",
      reason: "Account registration transaction reverted",
      txHash,
    };
  }

  // 3. 트랜잭션 원본 조회
  const tx = await provider.getTransaction(txHash);

  if (!tx) {
    throw new Error(`Transaction not found: ${txHash}`);
  }

  // 4. registUser 호출인지 확인
  const parsed = contentTradeContract.interface.parseTransaction({
    data: tx.data,
    value: tx.value,
  });

  if (!parsed || parsed.name !== "registUser") {
    return {
      status: "FAILED",
      reason: "Transaction did not call registUser",
      txHash,
    };
  }

  // 5. 등록 요청 addr 검증
  const expectedAddr = BigInt(`0x${addr}`);
  const registeredAddr = BigInt(parsed.args[0].toString());

  if (registeredAddr !== expectedAddr) {
    return {
      status: "FAILED",
      reason: "Registered addr does not match requested addr",
      txHash,
    };
  }

  // 6. 컨트랙트의 실제 등록 정보 확인
  const userInfo = await contentTradeContract.userInfoMap(receipt.from);

  const onChainAddr = BigInt(userInfo.addr.toString());

  if (onChainAddr !== expectedAddr) {
    return {
      status: "FAILED",
      reason: "User is not registered on-chain",
      txHash,
    };
  }

  // 7. 모든 검증 통과
  return {
    status: "CONFIRMED",
    txHash,
    reason: null,
  };
}

/**
 * Purchase(구매 요청) 트랜잭션 receipt 확인.
 * purchaseContent 호출 + EVM 실행 성공 여부를 검증한다.
 */
export async function checkPurchaseReceipt(
  txHash: string,
): Promise<PurchaseReceiptCheckResult> {
  // 1. 트랜잭션 Receipt 확인
  const receipt = await provider.getTransactionReceipt(txHash);

  if (!receipt) {
    return {
      status: "PENDING",
      txHash,
      reason: null,
    };
  }

  // 2. EVM 실행 실패 확인
  if (receipt.status !== 1) {
    return {
      status: "FAILED",
      reason: "Purchase transaction reverted",
      txHash,
    };
  }

  // 3. 트랜잭션 원본 조회
  const tx = await provider.getTransaction(txHash);

  if (!tx) {
    throw new Error(`Transaction not found: ${txHash}`);
  }

  // 4. purchaseContent 호출인지 확인
  const parsed = contentTradeContract.interface.parseTransaction({
    data: tx.data,
    value: tx.value,
  });

  if (!parsed || parsed.name !== "purchaseContent") {
    return {
      status: "FAILED",
      reason: "Transaction did not call purchaseContent",
      txHash,
    };
  }

  // 5. publicSignals 추출
  const publicSignals = parsed.args[3];

  if (!publicSignals || publicSignals.length !== 13) {
    return {
      status: "FAILED",
      reason: "Invalid purchase publicSignals",
      txHash,
    };
  }

  // 6. 필요한 Trade 정보 추출
  const tradeData = {
    cm_svr: publicSignals[0].toString(),
    cm_auth: publicSignals[1].toString(),

    c0: [
      publicSignals[6].toString(),
      publicSignals[7].toString(),
    ] as [string, string],

    c1_auth: publicSignals[8].toString(),
    c1_svr: publicSignals[9].toString(),

    c2: [
      publicSignals[10].toString(),
      publicSignals[11].toString(),
      publicSignals[12].toString(),
      publicSignals[13].toString(),
      publicSignals[14].toString(),
      publicSignals[15].toString(),
      publicSignals[16].toString()
    ] as [string, string, string, string, string, string, string],
  };

  // 7. 모든 검증 통과
  return {
    status: "CONFIRMED",
    txHash,
    reason: null,
    tradeData,
  };
}
/**
 * Ethereum transaction receipt 확인
 *
 * receipt == null
 *   -> 아직 pending
 *
 * receipt.status === 1
 *   -> transaction 성공
 *
 * receipt.status === 0
 *   -> transaction revert
 */
async function checkTransactionReceipt(
  txHash: string,
): Promise<ReceiptCheckResult> {
  if (!txHash) {
    throw new Error("Transaction hash is required");
  }

  const receipt = await provider.getTransactionReceipt(txHash);

  if (!receipt) {
    return {
      status: "PENDING",
      txHash: txHash,
      reason: null,
    };
  }

  // 성공
  if (receipt.status === 1) {
    return {
      status: "CONFIRMED",
      txHash: txHash,
      reason: null,
    };
  }

  // EVM 실행 실패
  return {
    status: "FAILED",
    reason: "transaction reverted",
    txHash: txHash,
  };
}