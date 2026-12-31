import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { categoryScopeTypeEnum, catalogItemTypeEnum } from '../../db/enums';
import { users } from '../auth/schema';

export const serviceCategories = pgTable(
  'service_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 80 }).notNull().unique(),
    type: categoryScopeTypeEnum('type').notNull().default('both'),
    sortOrder: smallint('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('idx_service_categories_name_lower').on(sql`lower(${t.name})`)],
);

export const catalogItems = pgTable(
  'catalog_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    categoryId: uuid('category_id').references(() => serviceCategories.id, {
      onDelete: 'set null',
    }),
    sku: varchar('sku', { length: 50 }).unique(),
    name: varchar('name', { length: 150 }).notNull(),
    type: catalogItemTypeEnum('type').notNull(),
    unit: varchar('unit', { length: 30 }).notNull(),
    sellPrice: integer('sell_price').notNull(),
    costPrice: integer('cost_price'),
    stockQty: integer('stock_qty'),
    minStock: integer('min_stock'),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_catalog_sell_price', sql`${t.sellPrice} >= 0`),
    check('chk_catalog_cost_price', sql`${t.costPrice} IS NULL OR ${t.costPrice} >= 0`),
    check('chk_catalog_min_stock', sql`${t.minStock} IS NULL OR ${t.minStock} >= 0`),
    check(
      'chk_catalog_stock_by_type',
      sql`(${t.type} = 'service' AND ${t.stockQty} IS NULL AND ${t.minStock} IS NULL) OR (${t.type} = 'part' AND ${t.stockQty} IS NOT NULL AND ${t.stockQty} >= 0)`,
    ),
    index('idx_catalog_items_type_active').on(t.type, t.isActive),
    index('idx_catalog_items_low_stock')
      .on(t.stockQty)
      .where(sql`${t.type} = 'part' AND ${t.isActive} = true AND ${t.minStock} IS NOT NULL`),
  ],
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 30 }),
    address: text('address'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_suppliers_name_not_blank', sql`length(trim(${t.name})) > 0`),
    uniqueIndex('uq_suppliers_name_normalized').on(sql`lower(trim(${t.name}))`),
    index('idx_suppliers_name_trgm').using('gin', sql`${t.name} gin_trgm_ops`),
    index('idx_suppliers_is_active').on(t.isActive),
  ],
);

export const stockInReceipts = pgTable(
  'stock_in_receipts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    receiptNumber: varchar('receipt_number', { length: 30 }).notNull().unique(),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'restrict' }),
    supplierName: varchar('supplier_name', { length: 120 }),
    referenceNo: varchar('reference_no', { length: 80 }),
    notes: text('notes'),
    totalCost: integer('total_cost').notNull().default(0),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    idempotencyKey: varchar('idempotency_key', { length: 64 }).unique(),
    idempotencyPayloadHash: varchar('idempotency_payload_hash', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_stock_in_total_cost', sql`${t.totalCost} >= 0`),
    index('idx_stock_in_receipts_received_at').on(t.receivedAt.desc()),
    index('idx_stock_in_receipts_supplier_id')
      .on(t.supplierId)
      .where(sql`${t.supplierId} IS NOT NULL`),
  ],
);

export const stockInItems = pgTable(
  'stock_in_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => stockInReceipts.id, { onDelete: 'cascade' }),
    catalogItemId: uuid('catalog_item_id')
      .notNull()
      .references(() => catalogItems.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitCost: integer('unit_cost'),
    lineTotal: integer('line_total'),
    previousStockQty: integer('previous_stock_qty').notNull(),
    newStockQty: integer('new_stock_qty').notNull(),
    previousCostPrice: integer('previous_cost_price'),
    newCostPrice: integer('new_cost_price'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('uq_stock_in_items_receipt_catalog').on(t.receiptId, t.catalogItemId),
    check('chk_stock_in_quantity', sql`${t.quantity} > 0`),
    check('chk_stock_in_unit_cost', sql`${t.unitCost} IS NULL OR ${t.unitCost} >= 0`),
    check(
      'chk_stock_in_line_total',
      sql`(${t.unitCost} IS NULL AND ${t.lineTotal} IS NULL) OR (${t.unitCost} IS NOT NULL AND ${t.lineTotal} = ${t.quantity} * ${t.unitCost})`,
    ),
    check('chk_stock_in_previous_stock', sql`${t.previousStockQty} >= 0`),
    check(
      'chk_stock_in_new_stock',
      sql`${t.newStockQty} = ${t.previousStockQty} + ${t.quantity}`,
    ),
    check(
      'chk_stock_in_previous_cost',
      sql`${t.previousCostPrice} IS NULL OR ${t.previousCostPrice} >= 0`,
    ),
    check('chk_stock_in_new_cost', sql`${t.newCostPrice} IS NULL OR ${t.newCostPrice} >= 0`),
    index('idx_stock_in_items_receipt_id').on(t.receiptId),
    index('idx_stock_in_items_catalog_item').on(t.catalogItemId, t.createdAt.desc()),
  ],
);
