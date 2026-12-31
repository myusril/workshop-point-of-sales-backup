ALTER TABLE "stock_in_receipts" ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(64);--> statement-breakpoint
ALTER TABLE "stock_in_receipts" ADD COLUMN IF NOT EXISTS "idempotency_payload_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "stock_in_receipts" DROP CONSTRAINT IF EXISTS "stock_in_receipts_idempotency_key_unique";--> statement-breakpoint
ALTER TABLE "stock_in_receipts" ADD CONSTRAINT "stock_in_receipts_idempotency_key_unique" UNIQUE("idempotency_key");
