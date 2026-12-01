-- 기존 tx_hash → request_tx_hash (거래 요청 트랜잭션 해시, 데이터 보존)
-- approval_tx_hash (거래 승인 트랜잭션 해시) 신규 추가
ALTER TABLE "buy_history" RENAME COLUMN "tx_hash" TO "request_tx_hash";

-- AlterTable
ALTER TABLE "buy_history" ADD COLUMN "approval_tx_hash" VARCHAR(66);
