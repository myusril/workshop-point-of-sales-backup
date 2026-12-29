import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { catalogItemTypeEnum, paymentMethodTypeEnum, transactionStatusTypeEnum } from '../../db/enums';
import { users } from '../auth/schema';
import { catalogItems } from '../catalog/schema';
import { customers, vehicles } from '../crm/schema';

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceNumber: varchar('invoice_number', { length: 30 }).notNull().unique(),
    idempotencyKey: varchar('idempotency_key', { length: 64 }).unique(),
    idempotencyPayloadHash: varchar('idempotency_payload_hash', { length: 64 }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id').references(() => vehicles.id, { onDelete: 'restrict' }),
    odometerKm: integer('odometer_km'),
    subtotal: integer('subtotal').notNull(),
    discountAmount: integer('discount_amount').notNull().default(0),
    taxAmount: integer('tax_amount').notNull().default(0),
    totalAmount: integer('total_amount').notNull(),
    roundingAdjustment: integer('rounding_adjustment').notNull().default(0),
    paymentMethod: paymentMethodTypeEnum('payment_method').notNull(),
    paidAmount: integer('paid_amount').notNull(),
    changeAmount: integer('change_amount').notNull().default(0),
    status: transactionStatusTypeEnum('status').notNull().default('completed'),
    notes: text('notes'),
    voidReason: text('void_reason'),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidedBy: uuid('voided_by').references(() => users.id, { onDelete: 'restrict' }),
    cashierId: uuid('cashier_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    transactedAt: timestamp('transacted_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_transactions_subtotal', sql`${t.subtotal} >= 0`),
    check(
      'chk_transactions_discount',
      sql`${t.discountAmount} >= 0 AND ${t.discountAmount} <= ${t.subtotal}`,
    ),
    check('chk_transactions_tax', sql`${t.taxAmount} >= 0`),
    check('chk_transactions_total', sql`${t.totalAmount} >= 0`),
    check('chk_transactions_paid', sql`${t.paidAmount} >= ${t.totalAmount} + ${t.roundingAdjustment}`),
    check('chk_transactions_change', sql`${t.changeAmount} >= 0`),
    check(
      'chk_transactions_rounding',
      sql`${t.roundingAdjustment} = 0 OR ${t.paymentMethod} = 'cash'`,
    ),
    check('chk_transactions_odometer', sql`${t.odometerKm} IS NULL OR ${t.odometerKm} >= 0`),
    check(
      'chk_transactions_amount_consistency',
      sql`${t.totalAmount} = ${t.subtotal} - ${t.discountAmount} + ${t.taxAmount} AND ${t.paidAmount} >= ${t.totalAmount} + ${t.roundingAdjustment} AND ${t.changeAmount} = ${t.paidAmount} - (${t.totalAmount} + ${t.roundingAdjustment})`,
    ),
    check(
      'chk_transactions_void_consistency',
      sql`(${t.status} = 'completed' AND ${t.voidReason} IS NULL AND ${t.voidedAt} IS NULL AND ${t.voidedBy} IS NULL) OR (${t.status} = 'voided' AND ${t.voidReason} IS NOT NULL AND length(trim(${t.voidReason})) >= 3 AND ${t.voidedAt} IS NOT NULL AND ${t.voidedBy} IS NOT NULL)`,
    ),
    check(
      'chk_transactions_vehicle_requires_customer',
      sql`${t.vehicleId} IS NULL OR ${t.customerId} IS NOT NULL`,
    ),
    index('idx_transactions_vehicle_history')
      .on(t.vehicleId, t.transactedAt.desc())
      .where(sql`${t.vehicleId} IS NOT NULL`),
    index('idx_transactions_customer_history')
      .on(t.customerId, t.transactedAt.desc())
      .where(sql`${t.customerId} IS NOT NULL`),
    index('idx_transactions_status_date').on(t.status, t.transactedAt.desc()),
  ],
);

export const transactionItems = pgTable(
  'transaction_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    catalogItemId: uuid('catalog_item_id')
      .notNull()
      .references(() => catalogItems.id, { onDelete: 'restrict' }),
    itemType: catalogItemTypeEnum('item_type').notNull(),
    itemName: varchar('item_name', { length: 150 }).notNull(),
    itemUnit: varchar('item_unit', { length: 30 }).notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unit_price').notNull(),
    unitCost: integer('unit_cost'),
    lineTotal: integer('line_total').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_tx_items_quantity', sql`${t.quantity} > 0`),
    check('chk_tx_items_unit_price', sql`${t.unitPrice} >= 0`),
    check('chk_tx_items_unit_cost', sql`${t.unitCost} IS NULL OR ${t.unitCost} >= 0`),
    check('chk_tx_items_line_total', sql`${t.lineTotal} = ${t.quantity} * ${t.unitPrice}`),
    index('idx_transaction_items_tx_id').on(t.transactionId),
  ],
);
