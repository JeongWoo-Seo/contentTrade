import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listPurchases, cancelPurchase } from '../services/purchaseService';
import { Pagination } from '../../novel/components/Pagination';
import type { PurchaseItem, BuyStatus, ApprovalStatus } from '../types';
import '../../novel/styles/NovelList.css';
import '../../novel/styles/MyRegistrations.css';

const PAGE_SIZE = 20;

// 구매 상태(BuyStatus) → 사용자 친화 라벨 + 배지 클래스.
const STATUS_META: Record<BuyStatus, { label: string; className: string }> = {
  REVIEWING: { label: '구매 진행 중', className: 'pending' },
  APPROVING: { label: '구매 진행 중', className: 'processing' },
  APPROVED: { label: '구매 승인 완료', className: 'approved' },
  REJECTED: { label: '구매 거절', className: 'rejected' },
};

// 취소 가능한 승인 상태 (승인 트랜잭션 제출 권한 획득 전)
const CANCELLABLE_APPROVAL_STATUSES: ApprovalStatus[] = ['PENDING', 'PROCESSING'];

type LoadStatus = 'loading' | 'loaded' | 'error';

function formatDate(iso: string): string {
  return iso ? iso.slice(0, 10) : '';
}

// 취소 상태를 우선 반영한 표시 라벨 + 배지 클래스.
function getDisplayMeta(item: PurchaseItem): { label: string; className: string } {
  if (item.cancelStatus === 'CANCELLED') {
    return { label: '취소 완료', className: 'cancelled' };
  }
  if (item.cancelStatus === 'TOO_LATE') {
    return { label: '취소 불가', className: 'too-late' };
  }
  return STATUS_META[item.status] ?? { label: item.status, className: '' };
}

export function Purchases() {
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<LoadStatus>('loading');

  // 취소 진행 상태 (중복 요청 방지)
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [cancelMessage, setCancelMessage] = useState('');
  const [cancelError, setCancelError] = useState(false);

  const load = useCallback(async (p: number) => {
    setStatus('loading');
    try {
      const data = await listPurchases({ page: p, size: PAGE_SIZE });
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setStatus('loaded');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load(page);
  }, [page, load]);

  const handleCancel = async (item: PurchaseItem) => {
    if (cancellingId !== null) return;

    setCancellingId(item.id);
    setCancelMessage('');
    setCancelError(false);

    try {
      // Market 서버의 거래 취소 API 호출 (블록체인 취소는 서버에서 처리)
      const result = await cancelPurchase(item.id);

      if (result.cancelStatus === 'CANCELLED') {
        setCancelMessage(`"${item.title}" 구매가 취소되었습니다.`);
      } else if (result.cancelStatus === 'TOO_LATE') {
        setCancelError(true);
        setCancelMessage(`"${item.title}"은(는) 이미 승인 절차가 진행 중이라 취소할 수 없습니다.`);
      } else {
        setCancelMessage('구매 취소 요청이 처리되었습니다.');
      }

      await load(page);
    } catch (err) {
      setCancelError(true);
      setCancelMessage(err instanceof Error ? err.message : '구매 취소 중 오류가 발생했습니다.');
    } finally {
      setCancellingId(null);
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="myreg-list">
      <header className="novel-list-header">
        <h2>구매 목록</h2>
      </header>

      {cancelMessage && (
        <div className={cancelError ? 'purchase-msg error' : 'purchase-msg'}>
          {cancelMessage}
        </div>
      )}

      {status === 'loading' && <p className="status-msg">불러오는 중...</p>}

      {status === 'error' && (
        <div className="status-msg error">
          <p>구매 목록을 불러오지 못했습니다. 다시 시도해주세요.</p>
          <button type="button" onClick={() => load(page)}>
            다시 시도
          </button>
        </div>
      )}

      {status === 'loaded' && items.length === 0 && (
        <div className="status-msg empty">
          <p>구매한 소설이 없습니다.</p>
          <Link to="/novels" className="new-button">
            소설 둘러보기
          </Link>
        </div>
      )}

      {status === 'loaded' && items.length > 0 && (
        <ul className="myreg-items">
          {items.map((item) => {
            const meta = getDisplayMeta(item);
            const cancellable =
              item.cancelStatus === 'NONE' &&
              CANCELLABLE_APPROVAL_STATUSES.includes(item.approvalStatus);
            return (
              <li key={item.id} className="myreg-item">
                <div className="myreg-header">
                  <h3 className="myreg-title">{item.title}</h3>
                  <span className={`status-badge ${meta.className}`}>{meta.label}</span>
                </div>
                <div className="myreg-meta">
                  <span className="myreg-price">{Number(item.price).toLocaleString()}원</span>
                  <span className="myreg-date">{formatDate(item.createdAt)}</span>
                </div>
                {item.status === 'REJECTED' && item.rejectionReason && (
                  <p className="myreg-rejection">거절 사유: {item.rejectionReason}</p>
                )}
                {item.status === 'APPROVED' && (
                  <Link to={`/purchases/${item.id}`} className="view-content-button">
                    콘텐츠 보기
                  </Link>
                )}
                {cancellable && (
                  <button
                    type="button"
                    className="cancel-button"
                    onClick={() => handleCancel(item)}
                    disabled={cancellingId !== null}
                  >
                    {cancellingId === item.id ? '취소 중…' : '구매 취소'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {status === 'loaded' && (
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      )}
    </div>
  );
}
