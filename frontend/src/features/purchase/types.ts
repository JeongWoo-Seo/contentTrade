// 구매(purchase) API request/response 타입 정의.

// 거래 정보 조회 응답 (GET /api/novels/:id/trade)
export interface TradeInfo {
  hCt: string;
  ctData: string;
  authorPkEnc: string;
  authorPkOwn: string;
  price: number;
  hK: string;
  serverPkEnc: string;
  serverPkOwn: string;
  alreadyPurchased: boolean;
}

// 구매 상태 (BuyStatus)
export type BuyStatus = 'REVIEWING' | 'APPROVING' | 'APPROVED' | 'REJECTED';

// 거래 승인 상태 (ApprovalStatus)
export type ApprovalStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SUBMITTING'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'FAILED';

// 거래 취소 상태 (CancelStatus)
export type CancelStatus = 'NONE' | 'REQUESTED' | 'CANCELLED' | 'TOO_LATE';

// 내 구매 목록 항목
export interface PurchaseItem {
  id: number; // BuyHistory.id (purchaseId)
  contentId: number;
  title: string;
  price: number;
  status: BuyStatus;
  approvalStatus: ApprovalStatus;
  cancelStatus: CancelStatus;
  rejectionReason: string | null;
  approvalTxHash: string | null;
  createdAt: string;
  updatedAt: string;
}

// 내 구매 목록 응답
export interface PurchaseListResponse {
  items: PurchaseItem[];
  page: number;
  size: number;
  total: number;
}

// 콘텐츠 열람 데이터 (GET /api/novels/purchaseList/:purchaseId)
export interface ContentViewData {
  purchaseId: number;
  title: string;
  approvalTxHash: string | null;
  encryptedData: string; // hex
  ctR: string;
  hK: string;
}

// 구매 취소 요청 응답 (POST /api/novels/purchaseList/:purchaseId/cancel)
export interface CancelPurchaseResponse {
  purchaseId: number;
  status: BuyStatus;
  approvalStatus: ApprovalStatus;
  cancelStatus: CancelStatus;
}
