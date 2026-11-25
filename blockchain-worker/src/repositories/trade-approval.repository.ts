import { prisma } from "../lib/prisma.js";

export const tradeApprovalTransactionRepository = {
  async findPending() {
    return prisma.tradeApprovalTransaction.findFirst({
      where: {
        status: "PENDING",
      },
      orderBy: {
        createdAt: "asc",
      },
    });
  },

  async findSubmitted() {
    return prisma.tradeApprovalTransaction.findFirst({
      where: {
        status: "SUBMITTED",
      },
      orderBy: {
        createdAt: "asc",
      },
    });
  },

  async findConfirmed() {
    return prisma.tradeApprovalTransaction.findFirst({
      where: { status: "CONFIRMED" },
      orderBy: { createdAt: "asc" },
    });
  },

  async findFailed() {
    return prisma.tradeApprovalTransaction.findFirst({
      where: { status: "FAILED" },
      orderBy: { createdAt: "asc" },
    });
  },

  async findByApprovalJobId(approvalJobId: string) {
    return prisma.tradeApprovalTransaction.findUnique({
      where: {
        approvalJobId,
      },
    });
  },

  async claim(approvalJobId: string) {
    const updated = await prisma.tradeApprovalTransaction.updateManyAndReturn({
      where: {
        approvalJobId,
        status: "PROOF_COMPLETED",
      },
      data: {
        status: "TX_PROCESSING",
        processingStartedAt: new Date(),
      },
    });

    if (updated.length === 0) {
      return null;
    }

    return updated[0];
  },

  async markConfirmed(id: number) {
    return prisma.tradeApprovalTransaction.update({
      where: { id },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
      },
    });
  },

  async markFailed(
    id: number,
    reason: string,
  ) {
    return prisma.tradeApprovalTransaction.update({
      where: { id },
      data: {
        status: "FAILED",
        jobFailureReason: reason,
        retryCount: {
          increment: 1,
        },
      },
    });
  },

  async delete(id: number) {
    return prisma.tradeApprovalTransaction.delete({
      where: { id, },
    });
  },
};