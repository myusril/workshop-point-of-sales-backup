CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."catalog_item_type" AS ENUM('service', 'part');--> statement-breakpoint
CREATE TYPE "public"."category_scope_type" AS ENUM('service', 'part', 'both');--> statement-breakpoint
CREATE TYPE "public"."payment_method_type" AS ENUM('cash', 'qris', 'transfer', 'card');--> statement-breakpoint
CREATE TYPE "public"."transaction_status_type" AS ENUM('completed', 'voided');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('owner', 'kasir');--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"device_info" varchar(180),
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"username" varchar(50) NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" DEFAULT 'kasir' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"phone" varchar(30),
	"phone_normalized" varchar(20),
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"plate_number" varchar(20) NOT NULL,
	"plate_normalized" varchar(20) NOT NULL,
	"brand" varchar(60) NOT NULL,
	"model" varchar(80) NOT NULL,
	"year" smallint,
	"color" varchar(40),
	"last_odometer_km" integer,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_plate_normalized_unique" UNIQUE("plate_normalized"),
	CONSTRAINT "chk_vehicles_year" CHECK ("vehicles"."year" IS NULL OR ("vehicles"."year" >= 1950 AND "vehicles"."year" <= 2100)),
	CONSTRAINT "chk_vehicles_odometer" CHECK ("vehicles"."last_odometer_km" IS NULL OR "vehicles"."last_odometer_km" >= 0)
);
--> statement-breakpoint
CREATE TABLE "catalog_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid,
	"sku" varchar(50),
	"name" varchar(150) NOT NULL,
	"type" "catalog_item_type" NOT NULL,
	"unit" varchar(30) NOT NULL,
	"sell_price" integer NOT NULL,
	"cost_price" integer,
	"stock_qty" integer,
	"min_stock" integer,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_items_sku_unique" UNIQUE("sku"),
	CONSTRAINT "chk_catalog_sell_price" CHECK ("catalog_items"."sell_price" >= 0),
	CONSTRAINT "chk_catalog_cost_price" CHECK ("catalog_items"."cost_price" IS NULL OR "catalog_items"."cost_price" >= 0),
	CONSTRAINT "chk_catalog_min_stock" CHECK ("catalog_items"."min_stock" IS NULL OR "catalog_items"."min_stock" >= 0),
	CONSTRAINT "chk_catalog_stock_by_type" CHECK (("catalog_items"."type" = 'service' AND "catalog_items"."stock_qty" IS NULL AND "catalog_items"."min_stock" IS NULL) OR ("catalog_items"."type" = 'part' AND "catalog_items"."stock_qty" IS NOT NULL AND "catalog_items"."stock_qty" >= 0))
);
--> statement-breakpoint
CREATE TABLE "service_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"type" "category_scope_type" DEFAULT 'both' NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "stock_in_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"catalog_item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost" integer,
	"supplier_name" varchar(120),
	"reference_no" varchar(80),
	"notes" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_stock_in_quantity" CHECK ("stock_in_entries"."quantity" > 0),
	CONSTRAINT "chk_stock_in_unit_cost" CHECK ("stock_in_entries"."unit_cost" IS NULL OR "stock_in_entries"."unit_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "transaction_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"catalog_item_id" uuid NOT NULL,
	"item_type" "catalog_item_type" NOT NULL,
	"item_name" varchar(150) NOT NULL,
	"item_unit" varchar(30) NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" integer NOT NULL,
	"unit_cost" integer,
	"line_total" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_tx_items_quantity" CHECK ("transaction_items"."quantity" > 0),
	CONSTRAINT "chk_tx_items_unit_price" CHECK ("transaction_items"."unit_price" >= 0),
	CONSTRAINT "chk_tx_items_unit_cost" CHECK ("transaction_items"."unit_cost" IS NULL OR "transaction_items"."unit_cost" >= 0),
	CONSTRAINT "chk_tx_items_line_total" CHECK ("transaction_items"."line_total" = "transaction_items"."quantity" * "transaction_items"."unit_price")
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_number" varchar(30) NOT NULL,
	"idempotency_key" varchar(64),
	"idempotency_payload_hash" varchar(64),
	"customer_id" uuid,
	"vehicle_id" uuid,
	"odometer_km" integer,
	"subtotal" integer NOT NULL,
	"discount_amount" integer DEFAULT 0 NOT NULL,
	"tax_amount" integer DEFAULT 0 NOT NULL,
	"total_amount" integer NOT NULL,
	"payment_method" "payment_method_type" NOT NULL,
	"paid_amount" integer NOT NULL,
	"change_amount" integer DEFAULT 0 NOT NULL,
	"status" "transaction_status_type" DEFAULT 'completed' NOT NULL,
	"notes" text,
	"void_reason" text,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"cashier_id" uuid NOT NULL,
	"transacted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_invoice_number_unique" UNIQUE("invoice_number"),
	CONSTRAINT "transactions_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "chk_transactions_subtotal" CHECK ("transactions"."subtotal" >= 0),
	CONSTRAINT "chk_transactions_discount" CHECK ("transactions"."discount_amount" >= 0 AND "transactions"."discount_amount" <= "transactions"."subtotal"),
	CONSTRAINT "chk_transactions_tax" CHECK ("transactions"."tax_amount" >= 0),
	CONSTRAINT "chk_transactions_total" CHECK ("transactions"."total_amount" >= 0),
	CONSTRAINT "chk_transactions_paid" CHECK ("transactions"."paid_amount" >= "transactions"."total_amount"),
	CONSTRAINT "chk_transactions_change" CHECK ("transactions"."change_amount" >= 0),
	CONSTRAINT "chk_transactions_odometer" CHECK ("transactions"."odometer_km" IS NULL OR "transactions"."odometer_km" >= 0),
	CONSTRAINT "chk_transactions_amount_consistency" CHECK ("transactions"."total_amount" = "transactions"."subtotal" - "transactions"."discount_amount" + "transactions"."tax_amount" AND "transactions"."change_amount" = "transactions"."paid_amount" - "transactions"."total_amount"),
	CONSTRAINT "chk_transactions_void_consistency" CHECK (("transactions"."status" = 'completed' AND "transactions"."void_reason" IS NULL AND "transactions"."voided_at" IS NULL AND "transactions"."voided_by" IS NULL) OR ("transactions"."status" = 'voided' AND "transactions"."void_reason" IS NOT NULL AND length(trim("transactions"."void_reason")) >= 3 AND "transactions"."voided_at" IS NOT NULL AND "transactions"."voided_by" IS NOT NULL)),
	CONSTRAINT "chk_transactions_vehicle_requires_customer" CHECK ("transactions"."vehicle_id" IS NULL OR "transactions"."customer_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" varchar(60) NOT NULL,
	"entity_type" varchar(40) NOT NULL,
	"entity_id" varchar(64) NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_address" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" varchar(20) PRIMARY KEY DEFAULT 'default' NOT NULL,
	"workshop_name" varchar(120) DEFAULT 'AutoPOS Bengkel' NOT NULL,
	"workshop_address" text,
	"workshop_phone" varchar(30),
	"receipt_header" text,
	"receipt_footer" text DEFAULT 'Terima kasih atas kepercayaan Anda.',
	"tax_rate_percent" smallint DEFAULT 0 NOT NULL,
	"currency" varchar(10) DEFAULT 'IDR' NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_settings_singleton" CHECK ("settings"."id" = 'default'),
	CONSTRAINT "chk_settings_tax_rate" CHECK ("settings"."tax_rate_percent" >= 0 AND "settings"."tax_rate_percent" <= 100)
);
--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_category_id_service_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."service_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_in_entries" ADD CONSTRAINT "stock_in_entries_catalog_item_id_catalog_items_id_fk" FOREIGN KEY ("catalog_item_id") REFERENCES "public"."catalog_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_in_entries" ADD CONSTRAINT "stock_in_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_items" ADD CONSTRAINT "transaction_items_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_items" ADD CONSTRAINT "transaction_items_catalog_item_id_catalog_items_id_fk" FOREIGN KEY ("catalog_item_id") REFERENCES "public"."catalog_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_cashier_id_users_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_user_active" ON "refresh_tokens" USING btree ("user_id") WHERE "refresh_tokens"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_users_username_lower" ON "users" USING btree (lower("username"));--> statement-breakpoint
CREATE INDEX "idx_customers_name_trgm" ON "customers" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_customers_phone_trgm" ON "customers" USING gin ("phone_normalized" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_vehicles_plate_trgm" ON "vehicles" USING gin ("plate_normalized" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_vehicles_customer_id" ON "vehicles" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_catalog_items_type_active" ON "catalog_items" USING btree ("type","is_active");--> statement-breakpoint
CREATE INDEX "idx_catalog_items_low_stock" ON "catalog_items" USING btree ("stock_qty") WHERE "catalog_items"."type" = 'part' AND "catalog_items"."is_active" = true AND "catalog_items"."min_stock" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_service_categories_name_lower" ON "service_categories" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "idx_stock_in_item_date" ON "stock_in_entries" USING btree ("catalog_item_id","received_at");--> statement-breakpoint
CREATE INDEX "idx_transaction_items_tx_id" ON "transaction_items" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "idx_transactions_vehicle_history" ON "transactions" USING btree ("vehicle_id","transacted_at" DESC NULLS LAST) WHERE "transactions"."vehicle_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_transactions_customer_history" ON "transactions" USING btree ("customer_id","transacted_at" DESC NULLS LAST) WHERE "transactions"."customer_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_transactions_status_date" ON "transactions" USING btree ("status","transacted_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs" USING btree ("entity_type","entity_id","created_at" DESC NULLS LAST);
--> statement-breakpoint
INSERT INTO "settings" ("id") VALUES ('default') ON CONFLICT DO NOTHING;
