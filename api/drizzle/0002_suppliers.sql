CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"phone" varchar(30),
	"address" text,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_suppliers_name_not_blank" CHECK (length(trim("suppliers"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "stock_in_receipts" ADD COLUMN "supplier_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_suppliers_name_normalized" ON "suppliers" USING btree (lower(trim("name")));--> statement-breakpoint
CREATE INDEX "idx_suppliers_name_trgm" ON "suppliers" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_suppliers_is_active" ON "suppliers" USING btree ("is_active");--> statement-breakpoint
ALTER TABLE "stock_in_receipts" ADD CONSTRAINT "stock_in_receipts_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_stock_in_receipts_supplier_id" ON "stock_in_receipts" USING btree ("supplier_id") WHERE "stock_in_receipts"."supplier_id" IS NOT NULL;