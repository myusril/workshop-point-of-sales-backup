import type { Database, DbExecutor, Transaction } from '../../db/client';
import { appError } from '../../lib/errors';
import { isPgUniqueViolation } from '../../lib/http';
import type { SystemService } from '../system/service';
import type { catalogItems as catalogItemsTable, serviceCategories as categoriesTable } from './schema';
import type {
  CreateCatalogItemInput,
  CreateCategoryInput,
  CreateStockInInput,
  UpdateCatalogItemInput,
  UpdateCategoryInput,
} from './dto';
import {
  decrementStock,
  findCatalogItemWithCategory,
  findCategoryById,
  incrementStock,
  insertCatalogItem,
  insertCategory,
  insertStockInEntry,
  listCatalogItemRows,
  listCategoryRows,
  listLowStockRows,
  listStockInRows,
  lockCatalogItemsForUpdate,
  updateCatalogItemRow,
  updateCategoryRow,
  type CatalogItemListFilters,
  type CatalogItemRow,
  type CatalogItemWithCategory,
  type CategoryRow,
  type StockInFilters,
} from './repository';

type Meta = { ipAddress?: string | null };

function toCategoryDto(row: CategoryRow) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    sort_order: row.sortOrder,
    is_active: row.isActive,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function isLowStock(item: CatalogItemRow): boolean {
  return (
    item.type === 'part' &&
    item.minStock !== null &&
    item.stockQty !== null &&
    item.stockQty <= item.minStock
  );
}

function toCatalogItemDto(item: CatalogItemWithCategory, includeCost: boolean) {
  return {
    id: item.id,
    category_id: item.categoryId,
    category_name: item.categoryName,
    sku: item.sku,
    name: item.name,
    type: item.type,
    unit: item.unit,
    sell_price: item.sellPrice,
    cost_price: includeCost ? item.costPrice : null,
    stock_qty: item.stockQty,
    min_stock: item.minStock,
    is_low_stock: isLowStock(item),
    description: item.description,
    is_active: item.isActive,
  };
}

function toStockInDto(row: {
  id: string;
  catalogItemId: string;
  quantity: number;
  unitCost: number | null;
  supplierName: string | null;
  referenceNo: string | null;
  notes: string | null;
  receivedAt: Date;
  createdBy: string;
  createdAt: Date;
  itemName: string;
  itemSku: string | null;
  createdByName: string;
}) {
  return {
    id: row.id,
    catalog_item_id: row.catalogItemId,
    item_name: row.itemName,
    item_sku: row.itemSku,
    quantity: row.quantity,
    unit_cost: row.unitCost,
    supplier_name: row.supplierName,
    reference_no: row.referenceNo,
    notes: row.notes,
    received_at: row.receivedAt.toISOString(),
    created_by: row.createdBy,
    created_by_name: row.createdByName,
    created_at: row.createdAt.toISOString(),
  };
}

function normalizeNullableText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export class CatalogService {
  constructor(
    private readonly db: Database,
    private readonly systemService: SystemService,
    private readonly getUserNames: (ids: string[]) => Promise<Map<string, string>>,
  ) {}

  async listCategories(filters: { type?: 'service' | 'part' | 'both'; isActive?: boolean }) {
    const rows = await listCategoryRows(this.db, filters);
    return rows.map(toCategoryDto);
  }

  async createCategory(actorId: string, input: CreateCategoryInput, meta?: Meta) {
    try {
      const row = await insertCategory(this.db, {
        name: input.name,
        type: input.type,
        sortOrder: input.sort_order,
      });
      if (!row) throw new Error('Failed to create category');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'category.create',
          entityType: 'service_category',
          entityId: row.id,
          metadata: { name: row.name, type: row.type },
          ipAddress: meta?.ipAddress ?? null,
        },
        this.db,
      );
      return toCategoryDto(row);
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateCategory();
      throw error;
    }
  }

  async updateCategory(actorId: string, id: string, input: UpdateCategoryInput, meta?: Meta) {
    const existing = await findCategoryById(this.db, id);
    if (!existing) throw appError.notFound('Kategori tidak ditemukan.');
    const patch: Partial<typeof categoriesTable.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.type !== undefined) patch.type = input.type;
    if (input.sort_order !== undefined) patch.sortOrder = input.sort_order;
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    try {
      const updated = await updateCategoryRow(this.db, id, patch);
      if (!updated) throw appError.notFound('Kategori tidak ditemukan.');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'category.update',
          entityType: 'service_category',
          entityId: updated.id,
          metadata: { changed_fields: Object.keys(input) },
          ipAddress: meta?.ipAddress ?? null,
        },
        this.db,
      );
      return toCategoryDto(updated);
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateCategory();
      throw error;
    }
  }

  async listCatalogItems(
    filters: CatalogItemListFilters,
    role: 'owner' | 'kasir',
    pagination: { limit: number; offset: number },
  ) {
    const effectiveFilters: CatalogItemListFilters = { ...filters };
    if (role === 'kasir') {
      effectiveFilters.isActive = true;
    }
    const { rows, total } = await listCatalogItemRows(this.db, effectiveFilters, pagination);
    return { rows: rows.map((item) => toCatalogItemDto(item, role === 'owner')), total };
  }

  async getCatalogItem(id: string, role: 'owner' | 'kasir') {
    const item = await findCatalogItemWithCategory(this.db, id);
    if (!item) throw appError.notFound('Item katalog tidak ditemukan.');
    if (role === 'kasir' && !item.isActive) {
      throw appError.notFound('Item katalog tidak ditemukan.');
    }
    return toCatalogItemDto(item, role === 'owner');
  }

  private async ensureCategoryExists(executor: DbExecutor, categoryId: string | null | undefined) {
    if (!categoryId) return;
    const category = await findCategoryById(executor, categoryId);
    if (!category) {
      throw appError.validation('Kategori yang dipilih tidak ditemukan.', [
        { field: 'category_id' },
      ]);
    }
  }

  async createCatalogItem(actorId: string, input: CreateCatalogItemInput, meta?: Meta) {
    await this.ensureCategoryExists(this.db, input.category_id);
    const isService = input.type === 'service';
    const unit = input.unit ?? (isService ? 'jasa' : 'pcs');
    const sku = normalizeNullableText(input.sku) ?? null;
    try {
      const row = await insertCatalogItem(this.db, {
        categoryId: input.category_id ?? null,
        sku,
        name: input.name,
        type: input.type,
        unit,
        sellPrice: input.sell_price,
        costPrice: input.cost_price ?? null,
        stockQty: isService ? null : (input.stock_qty ?? 0),
        minStock: isService ? null : (input.min_stock ?? null),
        description: input.description ?? null,
        isActive: input.is_active ?? true,
      });
      if (!row) throw new Error('Failed to create catalog item');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'catalog_item.create',
          entityType: 'catalog_item',
          entityId: row.id,
          metadata: { name: row.name, type: row.type, sku: row.sku },
          ipAddress: meta?.ipAddress ?? null,
        },
        this.db,
      );
      const withCategory = await findCatalogItemWithCategory(this.db, row.id);
      return toCatalogItemDto(withCategory ?? { ...row, categoryName: null }, true);
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateSku();
      throw error;
    }
  }

  async updateCatalogItem(actorId: string, id: string, input: UpdateCatalogItemInput, meta?: Meta) {
    const existing = await findCatalogItemWithCategory(this.db, id);
    if (!existing) throw appError.notFound('Item katalog tidak ditemukan.');
    if (input.category_id !== undefined) {
      await this.ensureCategoryExists(this.db, input.category_id);
    }
    const patch: Partial<typeof catalogItemsTable.$inferInsert> = {};
    if (input.category_id !== undefined) patch.categoryId = input.category_id;
    if (input.sku !== undefined) patch.sku = normalizeNullableText(input.sku) ?? null;
    if (input.name !== undefined) patch.name = input.name;
    if (input.unit !== undefined) patch.unit = input.unit;
    if (input.sell_price !== undefined) patch.sellPrice = input.sell_price;
    if (input.cost_price !== undefined) patch.costPrice = input.cost_price;
    if (input.min_stock !== undefined && existing.type === 'part') {
      patch.minStock = input.min_stock;
    }
    if (input.description !== undefined) patch.description = input.description;
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    try {
      const updated = await updateCatalogItemRow(this.db, id, patch);
      if (!updated) throw appError.notFound('Item katalog tidak ditemukan.');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'catalog_item.update',
          entityType: 'catalog_item',
          entityId: updated.id,
          metadata: { changed_fields: Object.keys(input) },
          ipAddress: meta?.ipAddress ?? null,
        },
        this.db,
      );
      const withCategory = await findCatalogItemWithCategory(this.db, id);
      return toCatalogItemDto(withCategory ?? { ...updated, categoryName: null }, true);
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateSku();
      throw error;
    }
  }

  async updateCatalogItemStatus(actorId: string, id: string, isActive: boolean, meta?: Meta) {
    const existing = await findCatalogItemWithCategory(this.db, id);
    if (!existing) throw appError.notFound('Item katalog tidak ditemukan.');
    const updated = await updateCatalogItemRow(this.db, id, { isActive });
    if (!updated) throw appError.notFound('Item katalog tidak ditemukan.');
    await this.systemService.recordAudit(
      {
        actorId,
        action: 'catalog_item.status',
        entityType: 'catalog_item',
        entityId: updated.id,
        metadata: { is_active: isActive },
        ipAddress: meta?.ipAddress ?? null,
      },
      this.db,
    );
    return { id: updated.id, is_active: updated.isActive };
  }

  async listStockIns(
    filters: StockInFilters,
    pagination: { limit: number; offset: number },
  ) {
    const { rows, total } = await listStockInRows(this.db, filters, pagination);
    const names = await this.getUserNames(rows.map((row) => row.createdBy));
    return {
      rows: rows.map((row) =>
        toStockInDto({ ...row, createdByName: names.get(row.createdBy) ?? 'Pengguna' }),
      ),
      total,
    };
  }

  async createStockIn(actorId: string, input: CreateStockInInput, meta?: Meta) {
    const receivedAt = input.received_at ? new Date(input.received_at) : new Date();
    return this.db.transaction(async (tx) => {
      const items = await lockCatalogItemsForUpdate(tx, [input.catalog_item_id]);
      const item = items[0];
      if (!item) throw appError.notFound('Item katalog tidak ditemukan.');
      if (item.type !== 'part') {
        throw appError.validation('Stok masuk hanya dapat dicatat untuk item bertipe sparepart.', [
          { field: 'catalog_item_id' },
        ]);
      }
      const useCostPrice =
        input.update_cost_price === true && input.unit_cost !== undefined && input.unit_cost !== null;
      const updatedStock = await incrementStock(
        tx,
        item.id,
        input.quantity,
        useCostPrice ? input.unit_cost : undefined,
      );
      if (updatedStock === null) throw appError.notFound('Item katalog tidak ditemukan.');
      const entry = await insertStockInEntry(tx, {
        catalogItemId: item.id,
        quantity: input.quantity,
        unitCost: input.unit_cost ?? null,
        supplierName: input.supplier_name ?? null,
        referenceNo: input.reference_no ?? null,
        notes: input.notes ?? null,
        receivedAt,
        createdBy: actorId,
      });
      if (!entry) throw new Error('Failed to create stock-in entry');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'stock_in.create',
          entityType: 'catalog_item',
          entityId: item.id,
          metadata: {
            entry_id: entry.id,
            quantity: input.quantity,
            stock_before: item.stockQty,
            stock_after: updatedStock,
            cost_price_updated: useCostPrice,
          },
          ipAddress: meta?.ipAddress ?? null,
        },
        tx,
      );
      return {
        entry: {
          id: entry.id,
          catalog_item_id: entry.catalogItemId,
          quantity: entry.quantity,
          unit_cost: entry.unitCost,
          supplier_name: entry.supplierName,
          reference_no: entry.referenceNo,
          received_at: entry.receivedAt.toISOString(),
        },
        updated_stock_qty: updatedStock,
      };
    });
  }

  // ---- Service interface for other modules (pos / reports) ----

  async lockItemsForUpdate(tx: Transaction, ids: string[]): Promise<CatalogItemRow[]> {
    return lockCatalogItemsForUpdate(tx, ids);
  }

  async decrementPartStock(tx: Transaction, id: string, quantity: number): Promise<number | null> {
    return decrementStock(tx, id, quantity);
  }

  async incrementPartStock(tx: Transaction, id: string, quantity: number): Promise<number | null> {
    return incrementStock(tx, id, quantity);
  }

  async findItemById(executor: DbExecutor, id: string): Promise<CatalogItemWithCategory | null> {
    return findCatalogItemWithCategory(executor, id);
  }

  async getLowStockItems(limit?: number) {
    const rows = await listLowStockRows(this.db, limit);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      stock_qty: row.stockQty ?? 0,
      min_stock: row.minStock ?? 0,
      unit: row.unit,
    }));
  }
}
