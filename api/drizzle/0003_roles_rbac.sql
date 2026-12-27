CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"is_builtin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_roles_code_format" CHECK ("roles"."code" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "chk_roles_name_not_blank" CHECK (length(trim("roles"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"module" varchar(40) NOT NULL,
	"can_view" boolean DEFAULT false NOT NULL,
	"can_create" boolean DEFAULT false NOT NULL,
	"can_update" boolean DEFAULT false NOT NULL,
	"can_delete" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_role_permissions_module" CHECK ("role_permissions"."module" IN ('dashboard', 'customers', 'catalog', 'suppliers', 'stock_in', 'transactions', 'reports', 'users', 'settings', 'access'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_roles_code_lower" ON "roles" USING btree (lower("code"));--> statement-breakpoint
CREATE UNIQUE INDEX "uq_roles_name_normalized" ON "roles" USING btree (lower(trim("name")));--> statement-breakpoint
CREATE UNIQUE INDEX "uq_role_permissions_role_module" ON "role_permissions" USING btree ("role_id","module");--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "roles" ("code", "name", "description", "is_builtin") VALUES
	('owner', 'Owner', 'Pemilik bengkel dengan akses penuh ke seluruh modul.', true),
	('admin', 'Admin', 'Administrator bengkel dengan akses sesuai delegasi Owner.', true),
	('cashier', 'Kasir', 'Staf kasir untuk pelayanan pelanggan dan transaksi harian.', true)
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "module", "can_view", "can_create", "can_update", "can_delete")
SELECT r.id, v.module, v.can_view, v.can_create, v.can_update, v.can_delete
FROM "roles" r
JOIN (VALUES
	('owner', 'dashboard', true, true, true, true),
	('owner', 'customers', true, true, true, true),
	('owner', 'catalog', true, true, true, true),
	('owner', 'suppliers', true, true, true, true),
	('owner', 'stock_in', true, true, true, true),
	('owner', 'transactions', true, true, true, true),
	('owner', 'reports', true, true, true, true),
	('owner', 'users', true, true, true, true),
	('owner', 'settings', true, true, true, true),
	('owner', 'access', true, true, true, true),
	('admin', 'dashboard', true, true, true, true),
	('admin', 'customers', true, true, true, true),
	('admin', 'catalog', true, true, true, true),
	('admin', 'suppliers', true, true, true, true),
	('admin', 'stock_in', true, true, true, true),
	('admin', 'transactions', true, true, true, true),
	('admin', 'reports', true, true, true, true),
	('admin', 'users', true, true, true, true),
	('admin', 'settings', true, true, true, true),
	('admin', 'access', false, false, false, false),
	('cashier', 'dashboard', false, false, false, false),
	('cashier', 'customers', true, true, true, false),
	('cashier', 'catalog', true, false, false, false),
	('cashier', 'suppliers', false, false, false, false),
	('cashier', 'stock_in', false, false, false, false),
	('cashier', 'transactions', true, true, true, true),
	('cashier', 'reports', false, false, false, false),
	('cashier', 'users', false, false, false, false),
	('cashier', 'settings', true, false, false, false),
	('cashier', 'access', false, false, false, false)
) AS v(role_code, module, can_view, can_create, can_update, can_delete) ON r.code = v.role_code
ON CONFLICT ("role_id", "module") DO NOTHING;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role_id" uuid;--> statement-breakpoint
UPDATE "users" SET "role_id" = (SELECT "id" FROM "roles" WHERE "code" = 'owner')
WHERE "role" = 'owner' AND "role_id" IS NULL;--> statement-breakpoint
UPDATE "users" SET "role_id" = (SELECT "id" FROM "roles" WHERE "code" = 'cashier')
WHERE "role" = 'kasir' AND "role_id" IS NULL;--> statement-breakpoint
UPDATE "users" SET "role_id" = (SELECT "id" FROM "roles" WHERE "code" = 'cashier')
WHERE "role_id" IS NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_users_role_id" ON "users" USING btree ("role_id");
