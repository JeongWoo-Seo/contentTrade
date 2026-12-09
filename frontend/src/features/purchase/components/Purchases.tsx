import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listPurchases } from '../services/purchaseService';
import { Pagination } from '../../novel/components/Pagination';
import type { PurchaseItem, BuyStatus } from '../types';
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

type LoadStatus = 'loading' | 'loaded' | 'error';

function formatDate(iso: string): string {
  return iso ? iso.slice(0, 10) : '';
}

export function Purchases() {
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<LoadStatus>('loading');

  const load = useCallback(async (p: number) => {
    setStatus('loading');
    try {
      const data = await listPurchases({ page: p, size: PAGE_SIZE });
      setItems(data.items);
      setTotal(data.total);
      setStatus('loaded');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load(page);
  }, [page, load]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="myreg-list">
      <header className="novel-list-header">
        <h2>구매 목록</h2>
      </header>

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
            const meta = STATUS_META[item.status] ?? { label: item.status, className: '' };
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
