import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { normalizePhone } from '../../lib/phone';
import { normalizePlate } from '../../lib/plate';
import { customers, vehicles } from './schema';

export type CustomerRow = typeof customers.$inferSelect;
export type VehicleRow = typeof vehicles.$inferSelect;

export type CustomerListFilters = { q?: string; isActive?: boolean };

function customerConditions(filters: CustomerListFilters) {
  const conditions = [];
  if (filters.isActive !== undefined) conditions.push(eq(customers.isActive, filters.isActive));
  if (filters.q) {
    const term = `%${filters.q}%`;
    const digits = normalizePhone(filters.q);
    const plateNorm = normalizePlate(filters.q);
    const qParts = [ilike(customers.name, term)];
    if (digits) qParts.push(ilike(customers.phoneNormalized, `%${digits}%`));
    const matchClauses = [];
    if (plateNorm.length > 0) matchClauses.push(ilike(vehicles.plateNormalized, `%${plateNorm}%`));
    matchClauses.push(ilike(vehicles.plateNumber, term));
    qParts.push(
      sql`EXISTS (SELECT 1 FROM ${vehicles} WHERE ${vehicles.customerId} = ${customers.id} AND (${sql.join(matchClauses, sql` OR `)}))`,
    );
    conditions.push(or(...qParts));
  }
  return conditions;
}

export async function listCustomerRows(
  executor: DbExecutor,
  filters: CustomerListFilters,
  pagination: { limit: number; offset: number },
): Promise<{ rows: CustomerRow[]; total: number }> {
  const conditions = customerConditions(filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select()
    .from(customers)
    .where(where)
    .orderBy(desc(customers.createdAt))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor.select({ value: count() }).from(customers).where(where);
  return { rows, total: totalRows[0]?.value ?? 0 };
}

export async function findCustomerById(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(customers).where(eq(customers.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function insertCustomer(
  executor: DbExecutor,
  values: typeof customers.$inferInsert,
): Promise<CustomerRow> {
  const rows = await executor.insert(customers).values(values).returning();
  const row = rows[0];
  if (!row) throw new Error('Failed to insert customer');
  return row;
}

export async function updateCustomerRow(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof customers.$inferInsert>,
) {
  const rows = await executor
    .update(customers)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(customers.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function findCustomersByIds(executor: DbExecutor, ids: string[]) {
  if (ids.length === 0) return [];
  return executor.select().from(customers).where(inArray(customers.id, ids));
}

export async function findVehiclesByIds(executor: DbExecutor, ids: string[]) {
  if (ids.length === 0) return [];
  return executor.select().from(vehicles).where(inArray(vehicles.id, ids));
}

export async function searchCustomerIdsByQuery(executor: DbExecutor, q: string): Promise<string[]> {
  const term = `%${q}%`;
  const digits = normalizePhone(q);
  const parts = [ilike(customers.name, term)];
  if (digits) parts.push(ilike(customers.phoneNormalized, `%${digits}%`));
  const rows = await executor
    .select({ id: customers.id })
    .from(customers)
    .where(or(...parts));
  return rows.map((row) => row.id);
}

export async function searchVehicleIdsByQuery(executor: DbExecutor, q: string): Promise<string[]> {
  const term = `%${q}%`;
  const plateNorm = normalizePlate(q);
  const parts = [
    ilike(vehicles.plateNumber, term),
    ilike(vehicles.brand, term),
    ilike(vehicles.model, term),
  ];
  if (plateNorm.length > 0) parts.push(ilike(vehicles.plateNormalized, `%${plateNorm}%`));
  const rows = await executor
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(or(...parts));
  return rows.map((row) => row.id);
}

export async function listVehiclesByCustomerIds(executor: DbExecutor, customerIds: string[]) {
  if (customerIds.length === 0) return [];
  return executor
    .select()
    .from(vehicles)
    .where(inArray(vehicles.customerId, customerIds))
    .orderBy(desc(vehicles.createdAt));
}

export type VehicleListFilters = { q?: string; customerId?: string; isActive?: boolean };

function vehicleConditions(filters: VehicleListFilters) {
  const conditions = [];
  if (filters.customerId) conditions.push(eq(vehicles.customerId, filters.customerId));
  if (filters.isActive !== undefined) conditions.push(eq(vehicles.isActive, filters.isActive));
  if (filters.q) {
    const term = `%${filters.q}%`;
    const plateNorm = normalizePlate(filters.q);
    const digits = normalizePhone(filters.q);
    const parts = [
      ilike(vehicles.plateNumber, term),
      ilike(vehicles.brand, term),
      ilike(vehicles.model, term),
      ilike(customers.name, term),
    ];
    if (plateNorm.length > 0) parts.push(ilike(vehicles.plateNormalized, `%${plateNorm}%`));
    if (digits) parts.push(ilike(customers.phoneNormalized, `%${digits}%`));
    conditions.push(or(...parts));
  }
  return conditions;
}

export async function listVehicleRowsWithCustomer(
  executor: DbExecutor,
  filters: VehicleListFilters,
  pagination: { limit: number; offset: number },
) {
  const conditions = vehicleConditions(filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select({
      vehicle: vehicles,
      customerName: customers.name,
      customerPhone: customers.phone,
      customerIsActive: customers.isActive,
    })
    .from(vehicles)
    .innerJoin(customers, eq(vehicles.customerId, customers.id))
    .where(where)
    .orderBy(desc(vehicles.createdAt))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor
    .select({ value: count() })
    .from(vehicles)
    .innerJoin(customers, eq(vehicles.customerId, customers.id))
    .where(where);
  return {
    rows: rows.map((row) => ({
      ...row.vehicle,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      customerIsActive: row.customerIsActive,
    })),
    total: totalRows[0]?.value ?? 0,
  };
}

export async function findVehicleWithCustomer(executor: DbExecutor, id: string) {
  const rows = await executor
    .select({
      vehicle: vehicles,
      customerName: customers.name,
      customerPhone: customers.phone,
      customerNotes: customers.notes,
      customerIsActive: customers.isActive,
    })
    .from(vehicles)
    .innerJoin(customers, eq(vehicles.customerId, customers.id))
    .where(eq(vehicles.id, id))
    .limit(1);
  const row = rows[0];
  return row
    ? {
        ...row.vehicle,
        customerName: row.customerName,
        customerPhone: row.customerPhone,
        customerNotes: row.customerNotes,
        customerIsActive: row.customerIsActive,
      }
    : null;
}

export async function findVehicleById(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function insertVehicle(
  executor: DbExecutor,
  values: typeof vehicles.$inferInsert,
): Promise<VehicleRow> {
  const rows = await executor.insert(vehicles).values(values).returning();
  const row = rows[0];
  if (!row) throw new Error('Failed to insert vehicle');
  return row;
}

export async function updateVehicleRow(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof vehicles.$inferInsert>,
) {
  const rows = await executor
    .update(vehicles)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(vehicles.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function updateVehicleOdometerIfGreater(
  executor: DbExecutor,
  vehicleId: string,
  odometerKm: number,
) {
  await executor
    .update(vehicles)
    .set({
      lastOdometerKm: sql`GREATEST(COALESCE(${vehicles.lastOdometerKm}, 0), ${odometerKm})`,
      updatedAt: new Date(),
    })
    .where(eq(vehicles.id, vehicleId));
}

export async function getVehicleRowsForCustomerIds(executor: DbExecutor, ids: string[]) {
  if (ids.length === 0) return [];
  return executor.select().from(vehicles).where(inArray(vehicles.customerId, ids));
}

