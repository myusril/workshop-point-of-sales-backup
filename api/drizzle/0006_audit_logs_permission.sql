ALTER TABLE "role_permissions" DROP CONSTRAINT IF EXISTS "chk_role_permissions_module";--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "chk_role_permissions_module" CHECK ("role_permissions"."module" IN ('dashboard', 'customers', 'catalog', 'suppliers', 'stock_in', 'transactions', 'reports', 'users', 'settings', 'audit_logs', 'access'));--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "module", "can_view", "can_create", "can_update", "can_delete")
SELECT r."id", 'audit_logs',
  (r."code" = 'owner'),
  (r."code" = 'owner'),
  (r."code" = 'owner'),
  (r."code" = 'owner')
FROM "roles" AS r
ON CONFLICT ("role_id", "module") DO NOTHING;--> statement-breakpoint
UPDATE "role_permissions"
SET "can_view" = true,
    "can_create" = true,
    "can_update" = true,
    "can_delete" = true,
    "updated_at" = now()
FROM "roles" AS r
WHERE "role_permissions"."role_id" = r."id"
  AND r."code" = 'owner'
  AND "role_permissions"."module" = 'audit_logs';
