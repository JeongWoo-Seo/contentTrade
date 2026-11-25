/*
  Warnings:

  - A unique constraint covering the columns `[purchase_id]` on the table `trade_approval_transactions` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "trade_approval_transactions_purchase_id_key" ON "trade_approval_transactions"("purchase_id");
