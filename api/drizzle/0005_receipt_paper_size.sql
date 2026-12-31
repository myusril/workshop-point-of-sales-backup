ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "receipt_paper_size" varchar(5) DEFAULT '80mm' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT IF EXISTS "chk_settings_paper_size";--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "chk_settings_paper_size" CHECK ("settings"."receipt_paper_size" IN ('58mm', '80mm'));
