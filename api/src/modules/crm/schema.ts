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
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 150 }).notNull(),
    phone: varchar('phone', { length: 30 }),
    phoneNormalized: varchar('phone_normalized', { length: 20 }),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_customers_name_trgm').using('gin', sql`${t.name} gin_trgm_ops`),
    index('idx_customers_phone_trgm').using('gin', sql`${t.phoneNormalized} gin_trgm_ops`),
  ],
);

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    plateNumber: varchar('plate_number', { length: 20 }).notNull(),
    plateNormalized: varchar('plate_normalized', { length: 20 }).notNull().unique(),
    brand: varchar('brand', { length: 60 }).notNull(),
    model: varchar('model', { length: 80 }).notNull(),
    year: smallint('year'),
    color: varchar('color', { length: 40 }),
    lastOdometerKm: integer('last_odometer_km'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_vehicles_plate_trgm').using('gin', sql`${t.plateNormalized} gin_trgm_ops`),
    index('idx_vehicles_customer_id').on(t.customerId),
    check('chk_vehicles_year', sql`${t.year} IS NULL OR (${t.year} >= 1950 AND ${t.year} <= 2100)`),
    check(
      'chk_vehicles_odometer',
      sql`${t.lastOdometerKm} IS NULL OR ${t.lastOdometerKm} >= 0`,
    ),
  ],
);
