import { prisma } from "../lib/prisma.js";
import { outboxRepository } from "./outbox.repository.js";

export const buyHistoryRepository = {
  // 특정 사용자의 특정 소설 구매 이력 조회 (진행중/완료 여부 확인용).
  async findByBuyerAndContent(buyerId: number, contentId: number) {
    return prisma.buyHistory.findFirst({
      where: { buyerId, contentId },
      select: { status: true },
    });
  },

  async findById(id: number) {
    return prisma.buyHistory.findUnique({
      where: { id },
      select: { id: true, requestTxHash: true },
    });
  },

  // 거래 승인 데이터 조회용: content(암호화 키/hash/작가) + buyer(pkEnc).
  async findByIdWithContentAndBuyer(id: number) {
    return prisma.buyHistory.findUnique({
      where: { id },
      select: {
        content: {
          select: {
            encryptedDataKey: true,
            price: true,
            hK: true,
            author: { select: { pkOwn: true } },
          },
        },
        buyer: { select: { pkEnc: true } },
      },
    });
  },

  // 내 구매 목록 조회: 콘텐츠 정보 + 상태 + 구매 일시.
  async findManyByBuyer(buyerId: number, skip: number, take: number) {
    const [items, total] = await Promise.all([
      prisma.buyHistory.findMany({
        where: { buyerId },
        select: {
          id: true,
          contentId: true,
          status: true,
          rejectionReason: true,
          approvalTxHash: true,
          createdAt: true,
          updatedAt: true,
          content: { select: { title: true, price: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.buyHistory.count({ where: { buyerId } }),
    ]);
    return { items, total };
  },

  // 콘텐츠 열람 데이터 조회: 승인 txHash + 암호화 데이터(encryptedData/ctR/h_k).
  async findApprovedByIdWithContent(purchaseId: number, buyerId: number) {
    return prisma.buyHistory.findFirst({
      where: { id: purchaseId, buyerId },
      select: {
        id: true,
        status: true,
        approvalTxHash: true,
        content: {
          select: { title: true, encryptedData: true, ctR: true, hK: true },
        },
      },
    });
  },

  /**
   * 구매 요청(BuyHistory) + 구매 요청 확인용 Outbox를 하나의 transaction으로 생성한다.
   * referenceId는 BuyHistory.id.
   */
  async createWithOutbox(data: {
    jobId: string;
    buyerId: number;
    contentId: number;
    requestTxHash: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const buyHistory = await tx.buyHistory.create({
        data: {
          buyerId: data.buyerId,
          contentId: data.contentId,
          status: "REVIEWING",
          requestTxHash: data.requestTxHash,
        },
      });

      await outboxRepository.create(tx, {
        jobId: data.jobId,
        jobType: "PURCHASE_VERIFICATION",
        referenceId: buyHistory.id,
      });

      return buyHistory;
    });
  },

  /**
   * 구매 이력 상태를 REVIEWING → APPROVING/REJECTED로 전이한다.
   * APPROVING(정상)인 경우 거래 승인 절차용 Outbox(TRADE_APPROVAL)를 함께 생성한다.
   * REVIEWING에서만 전이하므로 중복 결과 메시지에도 멱등하다.
   */
  async markPurchaseStatusWithOutbox({
    id,
    status,
    rejectionReason,
    tradeApprovalJobId,
  }: {
    id: number;
    status: "APPROVING" | "REJECTED";
    rejectionReason?: string;
    tradeApprovalJobId: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.buyHistory.updateMany({
        where: { id, status: "REVIEWING" },
        data: {
          status,
          rejectionReason: status === "REJECTED" ? (rejectionReason ?? null) : undefined,
        },
      });

      if (updated.count === 0) {
        return false;
      }

      // 정상(APPROVING)인 경우 거래 승인 절차를 위한 Outbox 생성
      if (status === "APPROVING") {
        await outboxRepository.create(tx, {
          jobId: tradeApprovalJobId,
          jobType: "TRADE_APPROVAL",
          referenceId: id,
        });
      }

      return true;
    });
  },

  /**
   * 거래 승인 성공 처리. APPROVING → APPROVED로 전이하며 approvalTxHash를 저장한다.
   * APPROVING에서만 전이하므로 중복 결과 메시지에도 멱등하다.
   */
  async markTradeApprovalConfirmed(purchaseId: number, approvalTxHash: string) {
    const updated = await prisma.buyHistory.updateManyAndReturn({
      where: { id: purchaseId, status: "APPROVING" },
      data: { status: "APPROVED", approvalTxHash },
    });

    if (updated.length === 0) {
      return null;
    }

    return updated[0];
  },

  /**
   * 거래 승인 실패 처리. APPROVING → REJECTED로 전이하며 rejectionReason을 저장한다.
   * APPROVING에서만 전이하므로 중복 결과 메시지에도 멱등하다.
   */
  async markTradeApprovalFailed(purchaseId: number, reason: string) {
    const updated = await prisma.buyHistory.updateManyAndReturn({
      where: { id: purchaseId, status: "APPROVING" },
      data: { status: "REJECTED", rejectionReason: reason },
    });

    if (updated.length === 0) {
      return null;
    }

    return updated[0];
  },
};
