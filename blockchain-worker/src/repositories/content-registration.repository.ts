import { prisma } from "../lib/prisma.js";

export const contentRegistrationTransactionRepository = {
  async findPending() {
    return prisma.contentRegistrationTransaction.findFirst({
      where: {
        status: "PENDING",
      },
      orderBy: {
        createdAt: "asc",
      },
    });
  },

  async findSubmitted() {
    return prisma.contentRegistrationTransaction.findFirst({
      where: {
        status: "SUBMITTED",
      },
      orderBy: {
        createdAt: "asc",
      },
    });
  },

  async findConfirmed() {
    return prisma.contentRegistrationTransaction.findFirst({
      where: { status: "CONFIRMED" },
      orderBy: { createdAt: "asc" },
    });
  },

  async findFailed() {
    return prisma.contentRegistrationTransaction.findFirst({
      where: { status: "FAILED" },
      orderBy: { createdAt: "asc" },
    });
  },

  async findByJobId(jobId: string) {
    return prisma.contentRegistrationTransaction.findUnique({
      where: {
        jobId,
      },
    });
  },

  async claim(jobId: string) {
    const updated = await prisma.contentRegistrationTransaction.updateManyAndReturn({
      where: {
        jobId,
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
    return prisma.contentRegistrationTransaction.update({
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
    return prisma.contentRegistrationTransaction.update({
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
    return prisma.contentRegistrationTransaction.delete({
      where: { id, },
    });
  },
};