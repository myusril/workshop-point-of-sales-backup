import { and, asc, count, desc, eq, exists, ilike, inArray, isNotNull, like, or, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { catalogItems, serviceCategories, stockInItems, stockInReceipts } from './schema';

export type CategoryRow = typeof serviceCategories.$inferSelect;
export type CatalogItemRow = typeof catalogItems.$inferSelect;

export async function listCategoryRows(
  executor: DbExecutor,
  filters: { type?: 'service' | 'part' | 'both'; isActive?: boolean },
): Promise<CategoryRow[]> {
  const conditions = [];
  if (filters.type) conditions.push(eq(serviceCategories.type, filters.type));
  if (filters.isActive !== undefined) conditions.push(eq(serviceCategories.isActive, filters.isActive));
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  return executor
    .select()
    .from(serviceCategories)
    .where(where)
    .orderBy(asc(serviceCategories.sortOrder), asc(serviceCategories.name));
}

export async function findCategoryById(executor: DbExecutor, id: string) {
  const rows = await executor
    .select()
    .from(serviceCategories)
    .where(eq(serviceCategories.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertCategory(
  executor: DbExecutor,
  values: typeof serviceCategories.$inferInsert,
) {
  const rows = await executor.insert(serviceCategories).values(values).returning();
  return rows[0] ?? null;
}

export async function updateCategoryRow(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof serviceCategories.$inferInsert>,
) {
  const rows = await executor
    .update(serviceCategories)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(serviceCategories.id, id))
    .returning();
  return rows[0] ?? null;
}

export type CatalogItemListFilters = {
  q?: string;
  type?: 'service' | 'part';
  categoryId?: string;
  isActive?: boolean;
  lowStock?: boolean;
};

function catalogListConditions(filters: CatalogItemListFilters) {
  const conditions = [];
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(or(ilike(catalogItems.name, term), ilike(catalogItems.sku, term)));
  }
  if (filters.type) conditions.push(eq(catalogItems.type, filters.type));
  if (filters.categoryId) conditions.push(eq(catalogItems.categoryId, filters.categoryId));
  if (filters.isActive !== undefined) conditions.push(eq(catalogItems.isActive, filters.isActive));
  if (filters.lowStock) {
    conditions.push(
      and(
        eq(catalogItems.type, 'part'),
        isNotNull(catalogItems.minStock),
        sql`${catalogItems.stockQty} <= ${catalogItems.minStock}`,
      ),
    );
  }
  return conditions;
}

export type CatalogItemWithCategory = CatalogItemRow & { categoryName: string | null };

export async function listCatalogItemRows(
  executor: DbExecutor,
  filters: CatalogItemListFilters,
  pagination: { limit: number; offset: number },
): Promise<{ rows: CatalogItemWithCategory[]; total: number }> {
  const conditions = catalogListConditions(filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select({ item: catalogItems, categoryName: serviceCategories.name })
    .from(catalogItems)
    .leftJoin(serviceCategories, eq(catalogItems.categoryId, serviceCategories.id))
    .where(where)
    .orderBy(asc(catalogItems.name))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor
    .select({ value: count() })
    .from(catalogItems)
    .where(where);
  return {
    rows: rows.map((row) => ({ ...row.item, categoryName: row.categoryName })),
    total: totalRows[0]?.value ?? 0,
  };
}

export async function findCatalogItemWithCategory(
  executor: DbExecutor,
  id: string,
): Promise<CatalogItemWithCategory | null> {
  const rows = await executor
    .select({ item: catalogItems, categoryName: serviceCategories.name })
    .from(catalogItems)
    .leftJoin(serviceCategories, eq(catalogItems.categoryId, serviceCategories.id))
    .where(eq(catalogItems.id, id))
    .limit(1);
  const row = rows[0];
  return row ? { ...row.item, categoryName: row.categoryName } : null;
}

export async function lockCatalogItemsForUpdate(
  executor: DbExecutor,
  ids: string[],
): Promise<CatalogItemRow[]> {
  if (ids.length === 0) return [];
  return executor
    .select()
    .from(catalogItems)
    .where(inArray(catalogItems.id, ids))
    .orderBy(asc(catalogItems.id))
    .for('update');
}

export async function insertCatalogItem(
  executor: DbExecutor,
  values: typeof catalogItems.$inferInsert,
) {
  const rows = await executor.insert(catalogItems).values(values).returning();
  return rows[0] ?? null;
}

export async function updateCatalogItemRow(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof catalogItems.$inferInsert>,
) {
  const rows = await executor
    .update(catalogItems)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(catalogItems.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function incrementStock(
  executor: DbExecutor,
  id: string,
  quantity: number,
  newCostPrice?: number | null,
) {
  const rows = await executor
    .update(catalogItems)
    .set({
      stockQty: sql`${catalogItems.stockQty} + ${quantity}`,
      updatedAt: new Date(),
      ...(newCostPrice !== undefined ? { costPrice: newCostPrice } : {}),
    })
    .where(eq(catalogItems.id, id))
    .returning({ stockQty: catalogItems.stockQty });
  return rows[0]?.stockQty ?? null;
}

export async function decrementStock(executor: DbExecutor, id: string, quantity: number) {
  const rows = await executor
    .update(catalogItems)
    .set({
      stockQty: sql`${catalogItems.stockQty} - ${quantity}`,
      updatedAt: new Date(),
    })
    .where(eq(catalogItems.id, id))
    .returning({ stockQty: catalogItems.stockQty });
  return rows[0]?.stockQty ?? null;
}

export async function listLowStockRows(executor: DbExecutor, limit?: number) {
  const query = executor
    .select({
      id: catalogItems.id,
      name: catalogItems.name,
      stockQty: catalogItems.stockQty,
      minStock: catalogItems.minStock,
      unit: catalogItems.unit,
    })
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.type, 'part'),
        eq(catalogItems.isActive, true),
        isNotNull(catalogItems.minStock),
        sql`${catalogItems.stockQty} <= ${catalogItems.minStock}`,
      ),
    )
    .orderBy(asc(catalogItems.stockQty), asc(catalogItems.name));
  return limit ? query.limit(limit) : query;
}

export type StockInFilters = {
  catalogItemId?: string;
  from?: Date;
  toExclusive?: Date;
  q?: string;
};

function stockInConditions(executor: DbExecutor, filters: StockInFilters) {
  const conditions = [];
  if (filters.catalogItemId) {
    conditions.push(
      exists(
        executor
          .select({ id: stockInItems.id })
          .from(stockInItems)
          .where(
            and(
              eq(stockInItems.receiptId, stockInReceipts.id),
              eq(stockInItems.catalogItemId, filters.catalogItemId),
            ),
          ),
      ),
    );
  }
  if (filters.from) {
    conditions.push(sql`${stockInReceipts.receivedAt} >= ${filters.from.toISOString()}`);
  }
  if (filters.toExclusive) {
    conditions.push(sql`${stockInReceipts.receivedAt} < ${filters.toExclusive.toISOString()}`);
  }
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(
        ilike(stockInReceipts.receiptNumber, term),
        ilike(stockInReceipts.supplierName, term),
        ilike(stockInReceipts.referenceNo, term),
        exists(
          executor
            .select({ id: stockInItems.id })
            .from(stockInItems)
            .innerJoin(catalogItems, eq(stockInItems.catalogItemId, catalogItems.id))
            .where(
              and(
                eq(stockInItems.receiptId, stockInReceipts.id),
                or(ilike(catalogItems.name, term), ilike(catalogItems.sku, term)),
              ),
            ),
        ),
      ),
    );
  }
  return conditions;
}

export type StockInReceiptRow = typeof stockInReceipts.$inferSelect;
export type StockInItemRow = typeof stockInItems.$inferSelect;

export type StockInItemWithCatalog = StockInItemRow & {
  itemName: string;
  itemSku: string | null;
  itemUnit: string;
};

export async function listStockInReceiptRows(
  executor: DbExecutor,
  filters: StockInFilters,
  pagination: { limit: number; offset: number },
) {
  const conditions = stockInConditions(executor, filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select()
    .from(stockInReceipts)
    .where(where)
    .orderBy(desc(stockInReceipts.receivedAt), desc(stockInReceipts.createdAt))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor
    .select({ value: count() })
    .from(stockInReceipts)
    .where(where);
  return { rows, total: totalRows[0]?.value ?? 0 };
}

export async function findStockInReceiptById(
  executor: DbExecutor,
  id: string,
): Promise<StockInReceiptRow | null> {
  const rows = await executor
    .select()
    .from(stockInReceipts)
    .where(eq(stockInReceipts.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function listStockInItemsByReceiptIds(
  executor: DbExecutor,
  receiptIds: string[],
): Promise<StockInItemWithCatalog[]> {
  if (receiptIds.length === 0) return [];
  const rows = await executor
    .select({
      item: stockInItems,
      itemName: catalogItems.name,
      itemSku: catalogItems.sku,
      itemUnit: catalogItems.unit,
    })
    .from(stockInItems)
    .innerJoin(catalogItems, eq(stockInItems.catalogItemId, catalogItems.id))
    .where(inArray(stockInItems.receiptId, receiptIds))
    .orderBy(asc(stockInItems.createdAt), asc(stockInItems.id));
  return rows.map((row) => ({
    ...row.item,
    itemName: row.itemName,
    itemSku: row.itemSku,
    itemUnit: row.itemUnit,
  }));
}

export async function getMaxReceiptNumberForPrefix(executor: DbExecutor, prefix: string) {
  const rows = await executor
    .select({ receiptNumber: stockInReceipts.receiptNumber })
    .from(stockInReceipts)
    .where(like(stockInReceipts.receiptNumber, `${prefix}%`))
    .orderBy(desc(stockInReceipts.receiptNumber))
    .limit(1);
  return rows[0]?.receiptNumber ?? null;
}

export async function insertStockInReceipt(
  executor: DbExecutor,
  values: typeof stockInReceipts.$inferInsert,
) {
  const rows = await executor.insert(stockInReceipts).values(values).returning();
  return rows[0] ?? null;
}

export async function insertStockInItems(
  executor: DbExecutor,
  values: Array<typeof stockInItems.$inferInsert>,
) {
  if (values.length === 0) return [];
  return executor.insert(stockInItems).values(values).returning();
}

export async function setCatalogItemStockAndCost(
  executor: DbExecutor,
  id: string,
  values: { stockQty: number; costPrice: number | null },
) {
  const rows = await executor
    .update(catalogItems)
    .set({
      stockQty: values.stockQty,
      costPrice: values.costPrice,
      updatedAt: new Date(),
    })
    .where(eq(catalogItems.id, id))
    .returning({ stockQty: catalogItems.stockQty, costPrice: catalogItems.costPrice });
  return rows[0] ?? null;
}
