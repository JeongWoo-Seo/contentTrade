/*
  Warnings:

  - The values [PROCESSING] on the enum `TransactionJobStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "TransactionJobStatus_new" AS ENUM ('PENDING', 'PROOF_COMPLETED', 'TX_PROCESSING', 'SUBMITTED', 'CONFIRMED', 'FAILED');
ALTER TABLE "public"."content_registration_transactions" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."trade_approval_transactions" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "content_registration_transactions" ALTER COLUMN "status" TYPE "TransactionJobStatus_new" USING ("status"::text::"TransactionJobStatus_new");
ALTER TABLE "trade_approval_transactions" ALTER COLUMN "status" TYPE "TransactionJobStatus_new" USING ("status"::text::"TransactionJobStatus_new");
ALTER TYPE "TransactionJobStatus" RENAME TO "TransactionJobStatus_old";
ALTER TYPE "TransactionJobStatus_new" RENAME TO "TransactionJobStatus";
DROP TYPE "public"."TransactionJobStatus_old";
ALTER TABLE "content_registration_transactions" ALTER COLUMN "status" SET DEFAULT 'PENDING';
ALTER TABLE "trade_approval_transactions" ALTER COLUMN "status" SET DEFAULT 'PENDING';
COMMIT;
