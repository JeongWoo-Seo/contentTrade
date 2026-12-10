import { authFetch } from '../../auth/services/authService';
import type { TradeInfo, PurchaseListResponse, ContentViewData, CancelPurchaseResponse } from '../types';

interface ApiErrorResponse {
  error?: string;
  message?: string;
}

async function parseError(res: Response): Promise<ApiErrorResponse> {
  return res.json().catch(() => ({})) as Promise<ApiErrorResponse>;
}

// 소설 거래 정보 조회 (h_ct, ct_data, 작가 pk_own, price, 서버 pk_enc/pk_own, h_k).
// 거래 불가(ACTIVE 아님) 또는 미존재 시 서버가 오류를 반환한다.
export async function getTradeInfo(id: number): Promise<TradeInfo> {
  const res = await authFetch(`/api/novels/${id}/trade`);

  if (!res.ok) {
    const data = await parseError(res);
    throw new Error(data?.message || data?.error || '거래 정보를 불러오지 못했습니다.');
  }
  return res.json() as Promise<TradeInfo>;
}

// 구매 승인 요청: contentId + requestTxHash를 서버에 전달한다.
// 서버가 contentId의 판매 상태(ACTIVE)를 검증하고, 판매 중이 아니면 오류를 반환한다.
export async function requestPurchase(contentId: number, requestTxHash: string): Promise<{ contentId: number; requestTxHash: string }> {
  const res = await authFetch(`/api/novels/${contentId}/purchase`, { method: 'POST', body: { requestTxHash } });

  if (!res.ok) {
    const data = await parseError(res);
    throw new Error(data?.message || data?.error || '구매 승인 요청에 실패했습니다.');
  }
  return res.json() as Promise<{ contentId: number; requestTxHash: string }>;
}

// 내 구매 목록 조회 (페이지네이션)
export async function listPurchases({ page = 1, size = 20 }: { page?: number; size?: number } = {}): Promise<PurchaseListResponse> {
  const res = await authFetch(`/api/novels/purchaseList?page=${page}&size=${size}`);

  if (!res.ok) {
    throw new Error('구매 목록을 불러오지 못했습니다.');
  }
  return res.json() as Promise<PurchaseListResponse>;
}

// 승인된 구매의 콘텐츠 열람 데이터 조회 (승인 txHash + 암호화 데이터 + ctR + h_k).
export async function getContentViewData(purchaseId: number): Promise<ContentViewData> {
  const res = await authFetch(`/api/novels/purchaseList/${purchaseId}`);

  if (!res.ok) {
    const data = await parseError(res);
    throw new Error(data?.message || data?.error || '콘텐츠 열람 정보를 불러오지 못했습니다.');
  }
  return res.json() as Promise<ContentViewData>;
}

export async function cancelPurchase(purchaseId: number): Promise<CancelPurchaseResponse> {
  const res = await authFetch(`/api/novels/purchaseList/${purchaseId}/cancel`, { method: 'POST' });

  if (!res.ok) {
    const data = await parseError(res);
    throw new Error(data?.message || data?.error || '구매 취소 요청에 실패했습니다.');
  }
  return res.json() as Promise<CancelPurchaseResponse>;
}
