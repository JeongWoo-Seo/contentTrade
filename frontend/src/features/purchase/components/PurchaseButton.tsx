import { useAuth } from '../../auth/hooks/useAuth';
import { getContractAddress } from '../../auth/services/contractService';
import { getTradeInfo, requestPurchase } from '../services/purchaseService';
import { getEna, submitPurchaseContent } from '../services/contractService';
import { computeAccountBalanceUpdate } from '../services/balance';
import { createPurchaseOrder, buildGenerateTradeInput } from '../services/purchaseOrder';
import { generateTradeProof } from '../services/proofService';
import { splitPointHex } from '../../../utils/crypto/util';
import type { NovelListItem } from '../../novel/types';

interface PurchaseButtonProps {
  item: NovelListItem;
  // 이 버튼이 현재 구매 절차를 진행 중인지 여부
  purchasing: boolean;
  // 다른 구매가 진행 중이면 비활성화 (한 번에 하나의 구매만 허용)
  disabled: boolean;
  onMessage: (message: string, isError: boolean) => void;
  onPurchasingChange: (id: number | null) => void;
}

export function PurchaseButton({
  item,
  purchasing,
  disabled,
  onMessage,
  onPurchasingChange,
}: PurchaseButtonProps) {
  const { getSecrets, getWallet } = useAuth();

  const handlePurchase = async () => {
    if (purchasing || disabled) return;

    onPurchasingChange(item.id);
    onMessage('', false);

    try {
      // [구매 절차 1/8] 거래 정보 조회
      // 서버가 거래 상태(ACTIVE)를 검증하고, 거래 불가면 오류를 반환한다.
      const tradeInfo = await getTradeInfo(item.id);

      // 이미 구매를 요청했거나 완료한 경우: 재구매하지 않고 안내한다.
      if (tradeInfo.alreadyPurchased) {
        onMessage(`"${item.title}"은(는) 이미 구매한 소설입니다.`, false);
        return;
      }

      // [구매 절차 2/8] 로그인 사용자의 addr로 계좌 암호화 잔액(ENA) 조회
      const secrets = getSecrets();
      const addr = secrets.addr;
      const kENA = secrets.kENA;
      if (!addr || !kENA) {
        throw new Error('로그인 정보가 없습니다.');
      }
      const deployment = await getContractAddress();
      const ena = await getEna(addr, deployment.contentTrade); // 계좌 미등록 시 오류

      // [구매 절차 3/8, 4/8] ENA 복호화 + price 차감 + 재암호화
      const balanceUpdate = await computeAccountBalanceUpdate(kENA, ena, BigInt(tradeInfo.price));

      // [구매 절차 5/8] Cm 및 주문 정보 암호화
      if (!secrets.pkEnc) {
        throw new Error('User encryption keys are missing');
      }

      const purchaseOrder = await createPurchaseOrder({
        pk_enc_cons: splitPointHex(secrets.pkEnc),
        pk_enc_svr: splitPointHex(tradeInfo.serverPkEnc),
        pk_enc_auth: splitPointHex(tradeInfo.authorPkEnc),
        pk_own_svr: tradeInfo.serverPkOwn,
        pk_own_auth: tradeInfo.authorPkOwn,
        h_k: tradeInfo.hK,
        price: BigInt(tradeInfo.price),
      });

      const input = buildGenerateTradeInput({
        purchaseOrder,
        balanceUpdate,
        hK: tradeInfo.hK,
        serverPkOwn: tradeInfo.serverPkOwn,
        authorPkOwn: tradeInfo.authorPkOwn,
        pkEnc: secrets.pkEnc,
        serverPkEnc: tradeInfo.serverPkEnc,
        authorPkEnc: tradeInfo.authorPkEnc,
        kENA,
      });

      // [구매 절차 6/8] Proof + public input 생성
      const { proof, publicSignals } = await generateTradeProof(input);

      // [구매 절차 7/8] 블록체인에서 ZK proof 검증
      const wallet = getWallet();
      if (!wallet) {
        throw new Error('지갑 정보가 없습니다.');
      }

      const txHash = await submitPurchaseContent({
        privateKey: wallet.privateKey,
        contractAddress: deployment.contentTrade,
        proof,
        publicSignals,
      });

      // [구매 절차 8/8] 거래 승인 요청을 tx_hash와 함께 서버에 전달
      await requestPurchase(item.id, txHash);

      onMessage(`"${item.title}" 구매 요청이 완료되었습니다.`, false);
    } catch (err) {
      // 거래 불가 / 존재하지 않음 / 네트워크·API 오류 → 절차 중단 + 안내.
      onMessage(err instanceof Error ? err.message : '구매 중 오류가 발생했습니다.', true);
    } finally {
      onPurchasingChange(null);
    }
  };

  return (
    <button
      type="button"
      className="purchase-button"
      onClick={handlePurchase}
      disabled={disabled}
    >
      {purchasing ? '구매 중…' : '구매'}
    </button>
  );
}
