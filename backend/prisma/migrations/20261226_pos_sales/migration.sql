ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'card';
ALTER TABLE "Sale" ADD COLUMN "cashierId" TEXT, ADD COLUMN "requestHash" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "snapshot" JSONB;
CREATE SEQUENCE "KcPosInvoice" START 1;
CREATE INDEX "Sale_createdAt_id_idx" ON "Sale"("createdAt","id");
