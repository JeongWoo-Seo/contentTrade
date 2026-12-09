import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getContentViewData } from '../services/purchaseService';
import { getApprovalTransaction } from '../services/contractService';
import { recoverDataEncKey, decryptContent } from '../services/content-decrypt';
import { hexToBytes } from '../../../utils/crypto/util';
import { useAuth } from '../../auth/hooks/useAuth';
import type { ContentViewData } from '../types';
import '../../novel/styles/NovelList.css';
import '../../novel/styles/MyRegistrations.css';

type LoadStatus = 'loading' | 'loaded' | 'error';

export function ContentView() {
  const { purchaseId } = useParams<{ purchaseId: string }>();
  const { getSecrets } = useAuth();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [contentData, setContentData] = useState<ContentViewData | null>(null);
  const [decryptedContent, setDecryptedContent] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    setDecryptedContent(null);
    try {
      // 1. Market 서버에서 승인 정보 + 암호화 데이터 조회
      const market = await getContentViewData(Number(purchaseId));

      if (!market.approvalTxHash) {
        throw new Error('승인 트랜잭션 정보가 없습니다.');
      }
      setContentData(market);

      // 2. 승인 txHash로 블록체인에서 승인 트랜잭션 조회 + publicSignals 디코딩
      const tx = await getApprovalTransaction(market.approvalTxHash);

      // 3. 사용자의 개인키 skEnc로 c0/c1/c2 복호화 → dataEncKey 복원
      const secrets = getSecrets();
      if (!secrets.skEnc) {
        throw new Error('암호화 키를 찾을 수 없습니다. 다시 로그인해주세요.');
      }
      const skEnc = BigInt(`0x${secrets.skEnc}`);
      const dataEncKey = await recoverDataEncKey(tx.publicSignals, skEnc);

      // 4. dataEncKey + ctR + encryptedData → 콘텐츠 복호화
      const plaintext = await decryptContent(
        hexToBytes(market.encryptedData),
        dataEncKey,
        BigInt(market.ctR),
      );

      setDecryptedContent(plaintext);
      setStatus('loaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : '콘텐츠를 불러오지 못했습니다.');
      setStatus('error');
    }
  }, [purchaseId, getSecrets]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="myreg-list">
      <header className="novel-list-header">
        <h2>콘텐츠 열람</h2>
      </header>

      {status === 'loading' && <p className="status-msg">불러오는 중...</p>}

      {status === 'error' && (
        <div className="status-msg error">
          <p>{error ?? '콘텐츠를 불러오지 못했습니다.'}</p>
          <button type="button" onClick={load}>
            다시 시도
          </button>
        </div>
      )}

      {status === 'loaded' && contentData && (
        <div className="content-view">
          <h3 className="content-view-title">{contentData.title}</h3>

          {/* 복호화된 콘텐츠 원문 표시 영역 */}
          <div className="content-view-body">{decryptedContent}</div>
        </div>
      )}
    </div>
  );
}
