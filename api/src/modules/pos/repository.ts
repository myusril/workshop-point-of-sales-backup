import { and, asc, count, desc, eq, gte, ilike, inArray, like, lt, or, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { transactions, transactionItems } from './schema';

export type TransactionRow = typeof transactions.$inferSelect;
export type TransactionItemRow = typeof transactionItems.$inferSelect;

export async function findTransactionByIdempotencyKey(executor: DbExecutor, key: string) {
  const rows = await executor
    .select()
    .from(transactions)
    .where(eq(transactions.idempotencyKey, key))
    .limit(1);
  return rows[0] ?? null;
}

export async function findTransactionById(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(transactions).where(eq(transactions.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function lockTransactionForUpdate(executor: DbExecutor, id: string) {
  const rows = await executor
    .select()
    .from(transactions)
    .where(eq(transactions.id, id))
    .limit(1)
    .for('update');
  return rows[0] ?? null;
}

export async function insertTransaction(
  executor: DbExecutor,
  values: typeof transactions.$inferInsert,
): Promise<TransactionRow> {
  const rows = await executor.insert(transactions).values(values).returning();
  const row = rows[0];
  if (!row) throw new Error('Failed to insert transaction');
  return row;
}

export async function insertTransactionItems(
  executor: DbExecutor,
  values: Array<typeof transactionItems.$inferInsert>,
): Promise<TransactionItemRow[]> {
  if (values.length === 0) return [];
  return executor.insert(transactionItems).values(values).returning();
}

export async function listTransactionItemsByTransactionIds(
  executor: DbExecutor,
  ids: string[],
) {
  if (ids.length === 0) return [];
  return executor
    .select()
    .from(transactionItems)
    .where(inArray(transactionItems.transactionId, ids))
    .orderBy(asc(transactionItems.createdAt), asc(transactionItems.id));
}

export async function itemCountsByTransactionIds(executor: DbExecutor, ids: string[]) {
  if (ids.length === 0) return new Map<string, number>();
  const rows = await executor
    .select({
      transactionId: transactionItems.transactionId,
      value: sql<number>`count(*)::int`,
    })
    .from(transactionItems)
    .where(inArray(transactionItems.transactionId, ids))
    .groupBy(transactionItems.transactionId);
  return new Map(rows.map((row) => [row.transactionId, row.value]));
}

export async function updateTransactionToVoid(
  executor: DbExecutor,
  id: string,
  values: {
    voidReason: string;
    voidedAt: Date;
    voidedBy: string;
  },
) {
  const rows = await executor
    .update(transactions)
    .set({
      status: 'voided',
      voidReason: values.voidReason,
      voidedAt: values.voidedAt,
      voidedBy: values.voidedBy,
      updatedAt: values.voidedAt,
    })
    .where(eq(transactions.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function getMaxInvoiceNumberForPrefix(executor: DbExecutor, prefix: string) {
  const sequenceExpr = sql`CAST(regexp_replace(${transactions.invoiceNumber}, '^[^-]+-[^-]+-', '') AS INTEGER)`;
  const rows = await executor
    .select({ invoiceNumber: transactions.invoiceNumber })
    .from(transactions)
    .where(like(transactions.invoiceNumber, `${prefix}%`))
    .orderBy(desc(sequenceExpr), desc(transactions.invoiceNumber))
    .limit(1);
  return rows[0]?.invoiceNumber ?? null;
}

export type TransactionListFilters = {
  from?: Date;
  toExclusive?: Date;
  paymentMethod?: 'cash' | 'qris' | 'transfer' | 'card';
  status?: 'completed' | 'voided';
  customerId?: string;
  vehicleId?: string;
  q?: string;
  qCustomerIds?: string[];
  qVehicleIds?: string[];
};

function transactionConditions(filters: TransactionListFilters) {
  const conditions = [];
  if (filters.from) conditions.push(gte(transactions.transactedAt, filters.from));
  if (filters.toExclusive) conditions.push(lt(transactions.transactedAt, filters.toExclusive));
  if (filters.paymentMethod) conditions.push(eq(transactions.paymentMethod, filters.paymentMethod));
  if (filters.status) conditions.push(eq(transactions.status, filters.status));
  if (filters.customerId) conditions.push(eq(transactions.customerId, filters.customerId));
  if (filters.vehicleId) conditions.push(eq(transactions.vehicleId, filters.vehicleId));
  if (filters.q) {
    const parts = [ilike(transactions.invoiceNumber, `%${filters.q}%`)];
    if (filters.qCustomerIds && filters.qCustomerIds.length > 0) {
      parts.push(inArray(transactions.customerId, filters.qCustomerIds));
    }
    if (filters.qVehicleIds && filters.qVehicleIds.length > 0) {
      parts.push(inArray(transactions.vehicleId, filters.qVehicleIds));
    }
    conditions.push(or(...parts));
  }
  return conditions;
}

export async function listTransactionRows(
  executor: DbExecutor,
  filters: TransactionListFilters,
  pagination: { limit: number; offset: number },
) {
  const conditions = transactionConditions(filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select()
    .from(transactions)
    .where(where)
    .orderBy(desc(transactions.transactedAt), desc(transactions.id))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor.select({ value: count() }).from(transactions).where(where);
  return { rows, total: totalRows[0]?.value ?? 0 };
}

export async function listVehicleTransactionRows(
  executor: DbExecutor,
  vehicleId: string,
  includeVoided: boolean,
  pagination: { limit: number; offset: number },
) {
  const conditions = [eq(transactions.vehicleId, vehicleId)];
  if (!includeVoided) conditions.push(eq(transactions.status, 'completed'));
  const where = and(...conditions);
  const rows = await executor
    .select()
    .from(transactions)
    .where(where)
    .orderBy(desc(transactions.transactedAt), desc(transactions.id))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor.select({ value: count() }).from(transactions).where(where);
  return { rows, total: totalRows[0]?.value ?? 0 };
}

export async function getCompletedStatsByCustomerIds(executor: DbExecutor, ids: string[]) {
  if (ids.length === 0) return [];
  return executor
    .select({
      customerId: transactions.customerId,
      count: sql<number>`count(*)::int`,
      spent: sql<string>`coalesce(sum(${transactions.totalAmount}), 0)::bigint`,
      lastAt: sql<Date | null>`max(${transactions.transactedAt})`,
    })
    .from(transactions)
    .where(
      and(
        inArray(transactions.customerId, ids),
        eq(transactions.status, 'completed'),
      ),
    )
    .groupBy(transactions.customerId);
}

export async function getVehicleHistorySummary(executor: DbExecutor, vehicleId: string) {
  const rows = await executor
    .select({
      visits: sql<number>`count(*)::int`,
      spent: sql<string>`coalesce(sum(${transactions.totalAmount}), 0)::bigint`,
      lastAt: sql<Date | null>`max(${transactions.transactedAt})`,
    })
    .from(transactions)
    .where(and(eq(transactions.vehicleId, vehicleId), eq(transactions.status, 'completed')));
  const row = rows[0];
  return {
    totalVisits: row?.visits ?? 0,
    totalSpent: Number(row?.spent ?? 0),
    lastAt: row?.lastAt ? new Date(row.lastAt) : null,
  };
}

export async function summarizeCompletedRange(
  executor: DbExecutor,
  from: Date,
  toExclusive: Date,
) {
  const rows = await executor
    .select({
      count: sql<number>`count(*)::int`,
      subtotal: sql<string>`coalesce(sum(${transactions.subtotal}), 0)::bigint`,
      discount: sql<string>`coalesce(sum(${transactions.discountAmount}), 0)::bigint`,
      tax: sql<string>`coalesce(sum(${transactions.taxAmount}), 0)::bigint`,
      total: sql<string>`coalesce(sum(${transactions.totalAmount}), 0)::bigint`,
      rounding: sql<string>`coalesce(sum(${transactions.roundingAdjustment}), 0)::bigint`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.status, 'completed'),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    );
  const row = rows[0];
  return {
    count: row?.count ?? 0,
    subtotal: Number(row?.subtotal ?? 0),
    discount: Number(row?.discount ?? 0),
    tax: Number(row?.tax ?? 0),
    total: Number(row?.total ?? 0),
    rounding: Number(row?.rounding ?? 0),
  };
}

export async function countVoidedInRange(executor: DbExecutor, from: Date, toExclusive: Date) {
  const rows = await executor
    .select({ value: sql<number>`count(*)::int` })
    .from(transactions)
    .where(
      and(
        eq(transactions.status, 'voided'),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    );
  return rows[0]?.value ?? 0;
}

export async function aggregateItemsForRange(
  executor: DbExecutor,
  from: Date,
  toExclusive: Date,
) {
  const rows = await executor
    .select({
      cogs: sql<string>`coalesce(round(sum(case when ${transactionItems.unitCost} is not null then ${transactionItems.unitCost} * ${transactionItems.quantity} else 0 end)), 0)::bigint`,
      netRevenue: sql<string>`coalesce(round(sum(case when ${transactionItems.unitCost} is not null and ${transactions.subtotal} > 0 then ${transactionItems.lineTotal}::numeric * (${transactions.subtotal} - ${transactions.discountAmount}) / ${transactions.subtotal} else 0 end)), 0)::bigint`,
      withoutCost: sql<number>`count(*) FILTER (WHERE ${transactionItems.unitCost} IS NULL)::int`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactionItems.transactionId, transactions.id))
    .where(
      and(
        eq(transactions.status, 'completed'),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    );
  const row = rows[0];
  return {
    cogs: Number(row?.cogs ?? 0),
    netRevenue: Number(row?.netRevenue ?? 0),
    withoutCost: row?.withoutCost ?? 0,
  };
}

export async function itemRevenueByTypeForRange(
  executor: DbExecutor,
  from: Date,
  toExclusive: Date,
) {
  return executor
    .select({
      itemType: transactionItems.itemType,
      revenue: sql<string>`coalesce(sum(${transactionItems.lineTotal}), 0)::bigint`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactionItems.transactionId, transactions.id))
    .where(
      and(
        eq(transactions.status, 'completed'),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    )
    .groupBy(transactionItems.itemType);
}

export async function byPaymentMethodForRange(
  executor: DbExecutor,
  from: Date,
  toExclusive: Date,
) {
  return executor
    .select({
      method: transactions.paymentMethod,
      transactions: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${transactions.totalAmount}), 0)::bigint`,
      rounding: sql<string>`coalesce(sum(${transactions.roundingAdjustment}), 0)::bigint`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.status, 'completed'),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    )
    .groupBy(transactions.paymentMethod);
}

const wibDayExpr = sql`to_char(${transactions.transactedAt} AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')`;

export async function dailyTrendForRange(executor: DbExecutor, from: Date, toExclusive: Date) {
  return executor
    .select({
      date: sql<string>`${wibDayExpr}`,
      transactions: sql<number>`count(*)::int`,
      revenue: sql<string>`coalesce(sum(${transactions.totalAmount}), 0)::bigint`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.status, 'completed'),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    )
    .groupBy(wibDayExpr)
    .orderBy(wibDayExpr);
}

export async function topItemsForRange(
  executor: DbExecutor,
  from: Date,
  toExclusive: Date,
  itemType: 'service' | 'part',
) {
  return executor
    .select({
      catalogItemId: transactionItems.catalogItemId,
      name: sql<string>`max(${transactionItems.itemName})`,
      quantitySold: sql<number>`coalesce(sum(${transactionItems.quantity}), 0)::int`,
      revenue: sql<string>`coalesce(sum(${transactionItems.lineTotal}), 0)::bigint`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactionItems.transactionId, transactions.id))
    .where(
      and(
        eq(transactions.status, 'completed'),
        eq(transactionItems.itemType, itemType),
        gte(transactions.transactedAt, from),
        lt(transactions.transactedAt, toExclusive),
      ),
    )
    .groupBy(transactionItems.catalogItemId)
    .orderBy(
      desc(sql`coalesce(sum(${transactionItems.quantity}), 0)`),
      desc(sql`coalesce(sum(${transactionItems.lineTotal}), 0)`),
    )
    .limit(5);
}

export async function recentTransactionRows(executor: DbExecutor, limit: number) {
  return executor
    .select()
    .from(transactions)
    .orderBy(desc(transactions.transactedAt), desc(transactions.id))
    .limit(limit);
}

export async function sumPartQuantitiesForTransaction(executor: DbExecutor, transactionId: string) {
  return executor
    .select({
      catalogItemId: transactionItems.catalogItemId,
      itemType: transactionItems.itemType,
      quantity: sql<number>`coalesce(sum(${transactionItems.quantity}), 0)::int`,
      rows: sql<number>`count(*)::int`,
    })
    .from(transactionItems)
    .where(eq(transactionItems.transactionId, transactionId))
    .groupBy(transactionItems.catalogItemId, transactionItems.itemType);
}

export async function countPartItemRows(executor: DbExecutor, transactionId: string) {
  const rows = await executor
    .select({ value: sql<number>`count(*)::int` })
    .from(transactionItems)
    .where(
      and(eq(transactionItems.transactionId, transactionId), eq(transactionItems.itemType, 'part')),
    );
  return rows[0]?.value ?? 0;
}
