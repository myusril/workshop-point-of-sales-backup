ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "cash_rounding_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "cash_rounding_unit" smallint DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "cash_rounding_mode" varchar(10) DEFAULT 'nearest' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT IF EXISTS "chk_settings_rounding_unit";--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "chk_settings_rounding_unit" CHECK ("settings"."cash_rounding_unit" IN (100, 500, 1000));--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT IF EXISTS "chk_settings_rounding_mode";--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "chk_settings_rounding_mode" CHECK ("settings"."cash_rounding_mode" IN ('nearest', 'down', 'up'));--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "rounding_adjustment" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT IF EXISTS "chk_transactions_rounding";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_rounding" CHECK ("transactions"."rounding_adjustment" = 0 OR "transactions"."payment_method" = 'cash');--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT IF EXISTS "chk_transactions_paid";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_paid" CHECK ("transactions"."paid_amount" >= "transactions"."total_amount" + "transactions"."rounding_adjustment");--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT IF EXISTS "chk_transactions_amount_consistency";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_amount_consistency" CHECK ("transactions"."total_amount" = "transactions"."subtotal" - "transactions"."discount_amount" + "transactions"."tax_amount" AND "transactions"."paid_amount" >= "transactions"."total_amount" + "transactions"."rounding_adjustment" AND "transactions"."change_amount" = "transactions"."paid_amount" - ("transactions"."total_amount" + "transactions"."rounding_adjustment"));--> statement-breakpoint
UPDATE "role_permissions" AS d
SET "can_view" = r."can_view",
    "can_create" = r."can_create",
    "can_update" = r."can_update",
    "can_delete" = r."can_delete",
    "updated_at" = now()
FROM "role_permissions" AS r
WHERE d."module" = 'dashboard' AND r."module" = 'reports' AND d."role_id" = r."role_id";--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "module", "can_view", "can_create", "can_update", "can_delete")
SELECT r."role_id", 'dashboard', r."can_view", r."can_create", r."can_update", r."can_delete"
FROM "role_permissions" AS r
WHERE r."module" = 'reports'
ON CONFLICT ("role_id", "module") DO NOTHING;
