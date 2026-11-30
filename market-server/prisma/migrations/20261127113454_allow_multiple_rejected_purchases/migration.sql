/*
  Warnings:

  - A unique constraint covering the columns `[buyer_id,content_id]` on the table `buy_history` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "buy_history_buyer_id_content_id_key";

-- CreateIndex
CREATE UNIQUE INDEX "buy_history_buyer_id_content_id_key" ON "buy_history"("buyer_id", "content_id") WHERE (status IN ('REVIEWING', 'APPROVING', 'APPROVED'));
