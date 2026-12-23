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

export const stockInEntries = pgTable(
  'stock_in_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    catalogItemId: uuid('catalog_item_id')
      .notNull()
      .references(() => catalogItems.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitCost: integer('unit_cost'),
    supplierName: varchar('supplier_name', { length: 120 }),
    referenceNo: varchar('reference_no', { length: 80 }),
    notes: text('notes'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_stock_in_quantity', sql`${t.quantity} > 0`),
    check('chk_stock_in_unit_cost', sql`${t.unitCost} IS NULL OR ${t.unitCost} >= 0`),
    index('idx_stock_in_item_date').on(t.catalogItemId, t.receivedAt),
  ],
);
