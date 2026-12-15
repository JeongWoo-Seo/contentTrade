/*
  Warnings:

  - A unique constraint covering the columns `[buyer_id,content_id]` on the table `buy_history` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUBMITTED', 'CONFIRMED', 'FAILED');

-- CreateEnum
CREATE TYPE "CancelStatus" AS ENUM ('NONE', 'REQUESTED', 'CANCELLED', 'TOO_LATE');

-- DropIndex
DROP INDEX "buy_history_buyer_id_content_id_key";

-- AlterTable
ALTER TABLE "buy_history" ADD COLUMN     "approval_status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "cancel_status" "CancelStatus" NOT NULL DEFAULT 'NONE';

-- CreateIndex
CREATE UNIQUE INDEX "buy_history_buyer_id_content_id_key" ON "buy_history"("buyer_id", "content_id") WHERE (status IN ('REVIEWING', 'APPROVING', 'APPROVED'));
