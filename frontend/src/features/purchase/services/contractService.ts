import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import type { Groth16Proof } from 'snarkjs';
import type { Ena } from './balance';
import ContentTradeArtifact from "../../../blockchain/ContentTrade.json";

const CONTENT_TRADE_ABI = ContentTradeArtifact.abi;
const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';
const RPC_URL = import.meta.env.VITE_BLOCKCHAIN_RPC_URL || 'http://localhost:8545';

export interface ContractDeployment {
  chainId: number;
  contentTrade: string;
  registContentVerifier: string;
  deployedAt: number;
}

/**
 * market-server의 컨트랙트 배포 정보 API에서 컨트랙트 주소를 조회한다.
 */
export async function getContractAddress(): Promise<ContractDeployment> {
  const res = await fetch(`${BASE_URL}/api/contracts/address`);

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.message || data?.error || '컨트랙트 주소를 불러오지 못했습니다.');
  }
  return res.json() as Promise<ContractDeployment>;
}

/**
 * 사용자의 addr로 스마트 컨트랙트에서 암호화된 계좌 잔액(ENA = {r, ct})을 조회한다.
 * 계좌가 등록되지 않았으면(r === 0) 오류를 던진다.
 */
export async function getEna(
  addr: string,
  contractAddress: string,
): Promise<Ena> {
  const provider = new JsonRpcProvider(RPC_URL);

  const contract = new Contract(
    contractAddress,
    CONTENT_TRADE_ABI,
    provider,
  );

  const [r, ct] = await contract.ena(BigInt(`0x${addr}`));

  if (r === 0n) {
    throw new Error('등록된 계좌가 없습니다.');
  }

  return { r, ct };
}


/**
 * ContentTrade.purchaseContent(a, b, c, publicSignals[13]) 트랜잭션을 전송한다.
 *
 * snarkjs Groth16 proof를 Solidity Groth16Verifier 형식으로 변환한다:
 * - a = [pi_a[0], pi_a[1]]
 * - b = [[pi_b[0][1], pi_b[0][0]], [pi_b[1][1], pi_b[1][0]]] (G2 좌표 순서 스왑)
 * - c = [pi_c[0], pi_c[1]]
 * - publicSignals = public input (문자열 → bigint)
 *
 * 반환값: tx 해시(오더 번호(orderNumber)가 아닌 tx 해시만 반환).
 */
export async function submitPurchaseContent({
  privateKey,
  contractAddress,
  proof,
  publicSignals,
}: {
  privateKey: string;
  contractAddress: string;
  proof: Groth16Proof;
  publicSignals: string[];
}): Promise<string> {
  const provider = new JsonRpcProvider(RPC_URL);
  const signer = new Wallet(privateKey, provider);
  const contract = new Contract(
    contractAddress,
    CONTENT_TRADE_ABI,
    signer,
  );

  // 1. Groth16 Proof 변환
  const a = [BigInt(proof.pi_a[0]), BigInt(proof.pi_a[1])];

  const b = [
    [BigInt(proof.pi_b[0][1]), BigInt(proof.pi_b[0][0])],
    [BigInt(proof.pi_b[1][1]), BigInt(proof.pi_b[1][0])],
  ];

  const c = [BigInt(proof.pi_c[0]), BigInt(proof.pi_c[1])];

  const pubSignals = publicSignals.map((s) => BigInt(s));

  // 2. Transaction 실행
  const tx = await contract.purchaseContent(a, b, c, pubSignals);

  console.log(`[purchaseContent] TX submitted: ${tx.hash}`);


  await tx.wait();

  return tx.hash;
}

// 승인 트랜잭션 조회 결과: txHash로 blockchain에서 approveTrade 트랜잭션을 조회하고,
// calldata에서 복호화에 필요한 publicSignals를 추출한다.
export interface ApprovalTransactionData {
  txHash: string;
  from: string;
  to: string | null;
  blockNumber: number | null;
  data: string; // raw calldata
  publicSignals: string[]; // approveTrade publicSignals (uint256[6])
}

export async function getApprovalTransaction(txHash: string): Promise<ApprovalTransactionData> {
  const provider = new JsonRpcProvider(RPC_URL);
  const tx = await provider.getTransaction(txHash);
  if (!tx) {
    throw new Error(`승인 트랜잭션을 찾을 수 없습니다: ${txHash}`);
  }

  const receipt = await provider.getTransactionReceipt(txHash);

  if (!receipt || receipt.status !== 1) {
    throw new Error("승인 트랜잭션이 성공적으로 처리되지 않았습니다.");
  }

  if (!tx.to) {
    throw new Error("컨트랙트 주소가 없습니다.");
  }
  const contract = new Contract(tx.to!, CONTENT_TRADE_ABI, provider);
  const decoded = contract.interface.decodeFunctionData('approveTrade', tx.data);
  const publicSignals = (decoded.publicSignals as readonly bigint[]).map((v) => v.toString());

  return {
    txHash,
    from: tx.from,
    to: tx.to,
    blockNumber: tx.blockNumber,
    data: tx.data,
    publicSignals,
  };
}
