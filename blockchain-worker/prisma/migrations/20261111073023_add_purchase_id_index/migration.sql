-- AlterTable
ALTER TABLE "trade_approval_transactions" ALTER COLUMN "trade_data" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "trade_approval_transactions_purchase_id_idx" ON "trade_approval_transactions"("purchase_id");
