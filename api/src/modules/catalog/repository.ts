import { and, asc, count, desc, eq, ilike, inArray, isNotNull, or, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { catalogItems, serviceCategories, stockInEntries } from './schema';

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

function stockInConditions(filters: StockInFilters) {
  const conditions = [];
  if (filters.catalogItemId) {
    conditions.push(eq(stockInEntries.catalogItemId, filters.catalogItemId));
  }
  if (filters.from) conditions.push(sql`${stockInEntries.receivedAt} >= ${filters.from.toISOString()}`);
  if (filters.toExclusive) {
    conditions.push(sql`${stockInEntries.receivedAt} < ${filters.toExclusive.toISOString()}`);
  }
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(
        ilike(catalogItems.name, term),
        ilike(catalogItems.sku, term),
        ilike(stockInEntries.supplierName, term),
        ilike(stockInEntries.referenceNo, term),
      ),
    );
  }
  return conditions;
}

export async function listStockInRows(
  executor: DbExecutor,
  filters: StockInFilters,
  pagination: { limit: number; offset: number },
) {
  const conditions = stockInConditions(filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select({
      entry: stockInEntries,
      itemName: catalogItems.name,
      itemSku: catalogItems.sku,
    })
    .from(stockInEntries)
    .innerJoin(catalogItems, eq(stockInEntries.catalogItemId, catalogItems.id))
    .where(where)
    .orderBy(desc(stockInEntries.receivedAt), desc(stockInEntries.createdAt))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor
    .select({ value: count() })
    .from(stockInEntries)
    .innerJoin(catalogItems, eq(stockInEntries.catalogItemId, catalogItems.id))
    .where(where);
  return {
    rows: rows.map((row) => ({
      ...row.entry,
      itemName: row.itemName,
      itemSku: row.itemSku,
    })),
    total: totalRows[0]?.value ?? 0,
  };
}

export async function insertStockInEntry(
  executor: DbExecutor,
  values: typeof stockInEntries.$inferInsert,
) {
  const rows = await executor.insert(stockInEntries).values(values).returning();
  return rows[0] ?? null;
}
