DROP TABLE IF EXISTS "stock_in_entries" CASCADE;--> statement-breakpoint
CREATE TABLE "stock_in_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receipt_id" uuid NOT NULL,
	"catalog_item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost" integer,
	"line_total" integer,
	"previous_stock_qty" integer NOT NULL,
	"new_stock_qty" integer NOT NULL,
	"previous_cost_price" integer,
	"new_cost_price" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_stock_in_items_receipt_catalog" UNIQUE("receipt_id","catalog_item_id"),
	CONSTRAINT "chk_stock_in_quantity" CHECK ("stock_in_items"."quantity" > 0),
	CONSTRAINT "chk_stock_in_unit_cost" CHECK ("stock_in_items"."unit_cost" IS NULL OR "stock_in_items"."unit_cost" >= 0),
	CONSTRAINT "chk_stock_in_line_total" CHECK (("stock_in_items"."unit_cost" IS NULL AND "stock_in_items"."line_total" IS NULL) OR ("stock_in_items"."unit_cost" IS NOT NULL AND "stock_in_items"."line_total" = "stock_in_items"."quantity" * "stock_in_items"."unit_cost")),
	CONSTRAINT "chk_stock_in_previous_stock" CHECK ("stock_in_items"."previous_stock_qty" >= 0),
	CONSTRAINT "chk_stock_in_new_stock" CHECK ("stock_in_items"."new_stock_qty" = "stock_in_items"."previous_stock_qty" + "stock_in_items"."quantity"),
	CONSTRAINT "chk_stock_in_previous_cost" CHECK ("stock_in_items"."previous_cost_price" IS NULL OR "stock_in_items"."previous_cost_price" >= 0),
	CONSTRAINT "chk_stock_in_new_cost" CHECK ("stock_in_items"."new_cost_price" IS NULL OR "stock_in_items"."new_cost_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_in_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receipt_number" varchar(30) NOT NULL,
	"supplier_name" varchar(120),
	"reference_no" varchar(80),
	"notes" text,
	"total_cost" integer DEFAULT 0 NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_in_receipts_receipt_number_unique" UNIQUE("receipt_number"),
	CONSTRAINT "chk_stock_in_total_cost" CHECK ("stock_in_receipts"."total_cost" >= 0)
);
--> statement-breakpoint
ALTER TABLE "stock_in_items" ADD CONSTRAINT "stock_in_items_receipt_id_stock_in_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."stock_in_receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_in_items" ADD CONSTRAINT "stock_in_items_catalog_item_id_catalog_items_id_fk" FOREIGN KEY ("catalog_item_id") REFERENCES "public"."catalog_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_in_receipts" ADD CONSTRAINT "stock_in_receipts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_stock_in_items_receipt_id" ON "stock_in_items" USING btree ("receipt_id");--> statement-breakpoint
CREATE INDEX "idx_stock_in_items_catalog_item" ON "stock_in_items" USING btree ("catalog_item_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_stock_in_receipts_received_at" ON "stock_in_receipts" USING btree ("received_at" DESC NULLS LAST);