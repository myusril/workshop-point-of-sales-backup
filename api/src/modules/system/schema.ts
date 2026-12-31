import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/schema';

export const settings = pgTable(
  'settings',
  {
    id: varchar('id', { length: 20 }).primaryKey().default('default'),
    workshopName: varchar('workshop_name', { length: 120 }).notNull().default('AutoPOS Bengkel'),
    workshopAddress: text('workshop_address'),
    workshopPhone: varchar('workshop_phone', { length: 30 }),
    receiptHeader: text('receipt_header'),
    receiptFooter: text('receipt_footer').default('Terima kasih atas kepercayaan Anda.'),
    receiptPaperSize: varchar('receipt_paper_size', { length: 5 }).notNull().default('80mm'),
    taxRatePercent: smallint('tax_rate_percent').notNull().default(0),
    cashRoundingEnabled: boolean('cash_rounding_enabled').notNull().default(true),
    cashRoundingUnit: smallint('cash_rounding_unit').notNull().default(100),
    cashRoundingMode: varchar('cash_rounding_mode', { length: 10 }).notNull().default('nearest'),
    currency: varchar('currency', { length: 10 }).notNull().default('IDR'),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('chk_settings_singleton', sql`${t.id} = 'default'`),
    check(
      'chk_settings_tax_rate',
      sql`${t.taxRatePercent} >= 0 AND ${t.taxRatePercent} <= 100`,
    ),
    check('chk_settings_rounding_unit', sql`${t.cashRoundingUnit} IN (100, 500, 1000)`),
    check(
      'chk_settings_rounding_mode',
      sql`${t.cashRoundingMode} IN ('nearest', 'down', 'up')`,
    ),
    check('chk_settings_paper_size', sql`${t.receiptPaperSize} IN ('58mm', '80mm')`),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 60 }).notNull(),
    entityType: varchar('entity_type', { length: 40 }).notNull(),
    entityId: varchar('entity_id', { length: 64 }).notNull(),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    summary: text('summary'),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_audit_logs_entity').on(t.entityType, t.entityId, t.createdAt.desc())],
);
