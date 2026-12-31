import type { Database, DbExecutor, Transaction } from '../../db/client';
import { canonicalJson, sha256Hex } from '../../lib/canonical-json';
import { appError, type ErrorDetail } from '../../lib/errors';
import { isPgUniqueViolation } from '../../lib/http';
import { wibInvoiceDate } from '../../lib/time';
import type { SystemService } from '../system/service';
import type { catalogItems as catalogItemsTable, serviceCategories as categoriesTable } from './schema';
import type { suppliers as suppliersTable } from './schema';
import type {
  CreateCatalogItemInput,
  CreateCategoryInput,
  CreateStockInInput,
  CreateSupplierInput,
  UpdateCatalogItemInput,
  UpdateCategoryInput,
  UpdateSupplierInput,
} from './dto';
import {
  countReceiptsForSupplier,
  decrementStock,
  deleteSupplierRow,
  findCatalogItemWithCategory,
  findCategoryById,
  findStockInReceiptById,
  findStockInReceiptByIdempotencyKey,
  findSupplierById,
  findSupplierByIdForUpdate,
  getMaxReceiptNumberForPrefix,
  incrementStock,
  insertCatalogItem,
  insertCategory,
  insertStockInItems,
  insertStockInReceipt,
  insertSupplier,
  listCatalogItemRows,
  listCategoryRows,
  listLowStockRows,
  listStockInItemsByReceiptIds,
  listStockInReceiptRows,
  listSupplierRows,
  lockCatalogItemsForUpdate,
  setCatalogItemStockAndCost,
  updateCatalogItemRow,
  updateCategoryRow,
  updateSupplierRow,
  type CatalogItemListFilters,
  type CatalogItemRow,
  type CatalogItemWithCategory,
  type CategoryRow,
  type StockInFilters,
  type StockInItemWithCatalog,
  type StockInReceiptRow,
  type SupplierWithReceiptsCount,
} from './repository';

type Meta = { ipAddress?: string | null };

function toSupplierDto(row: SupplierWithReceiptsCount) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    is_active: row.isActive,
    receipts_count: row.receiptsCount,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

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

function calculateWeightedAverageCost(
  previousStockQty: number,
  previousCostPrice: number | null,
  quantity: number,
  unitCost: number | null,
): number | null {
  if (unitCost === null) return previousCostPrice;
  if (previousStockQty <= 0 || previousCostPrice === null) return unitCost;
  const numerator =
    BigInt(previousStockQty) * BigInt(previousCostPrice) + BigInt(quantity) * BigInt(unitCost);
  const denominator = BigInt(previousStockQty) + BigInt(quantity);
  const rounded = (numerator * 2n + denominator) / (2n * denominator);
  return Number(rounded);
}

function toStockInItemBase(item: StockInItemWithCatalog) {
  return {
    id: item.id,
    catalog_item_id: item.catalogItemId,
    item_name: item.itemName,
    item_sku: item.itemSku,
    item_unit: item.itemUnit,
    quantity: item.quantity,
    unit_cost: item.unitCost,
    line_total: item.lineTotal,
  };
}

function stockInHeaderDto(
  receipt: StockInReceiptRow,
  items: StockInItemWithCatalog[],
  createdByName: string,
) {
  return {
    id: receipt.id,
    receipt_number: receipt.receiptNumber,
    supplier_id: receipt.supplierId,
    supplier_name: receipt.supplierName,
    reference_no: receipt.referenceNo,
    notes: receipt.notes,
    received_at: receipt.receivedAt.toISOString(),
    items_count: items.length,
    total_quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    total_cost: receipt.totalCost,
    created_by: receipt.createdBy,
    created_by_name: createdByName,
    created_at: receipt.createdAt.toISOString(),
  };
}

function buildStockInListDto(
  receipt: StockInReceiptRow,
  items: StockInItemWithCatalog[],
  createdByName: string,
) {
  return {
    ...stockInHeaderDto(receipt, items, createdByName),
    items: items.map(toStockInItemBase),
  };
}

function buildStockInDetailDto(
  receipt: StockInReceiptRow,
  items: StockInItemWithCatalog[],
  createdByName: string,
) {
  return {
    ...stockInHeaderDto(receipt, items, createdByName),
    items: items.map((item) => ({
      ...toStockInItemBase(item),
      previous_stock_qty: item.previousStockQty,
      new_stock_qty: item.newStockQty,
      previous_cost_price: item.previousCostPrice,
      new_cost_price: item.newCostPrice,
    })),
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
          metadata: {
            name: updated.name,
            changed_fields: Object.keys(input),
            before: {
              name: existing.name,
              type: existing.type,
              sort_order: existing.sortOrder,
              is_active: existing.isActive,
            },
            after: {
              name: updated.name,
              type: updated.type,
              sort_order: updated.sortOrder,
              is_active: updated.isActive,
            },
          },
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

  async listSuppliers(
    filters: { search?: string; isActive?: boolean },
    pagination: { limit: number; offset: number },
  ) {
    const { rows, total } = await listSupplierRows(this.db, filters, pagination);
    return { rows: rows.map(toSupplierDto), total };
  }

  async createSupplier(actorId: string, input: CreateSupplierInput, meta?: Meta) {
    try {
      const row = await insertSupplier(this.db, {
        name: input.name,
        phone: normalizeNullableText(input.phone) ?? null,
        address: normalizeNullableText(input.address) ?? null,
        notes: normalizeNullableText(input.notes) ?? null,
      });
      if (!row) throw new Error('Failed to create supplier');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'supplier.create',
          entityType: 'supplier',
          entityId: row.id,
          metadata: { name: row.name },
          ipAddress: meta?.ipAddress ?? null,
        },
        this.db,
      );
      return toSupplierDto({ ...row, receiptsCount: 0 });
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateSupplier();
      throw error;
    }
  }

  async updateSupplier(actorId: string, id: string, input: UpdateSupplierInput, meta?: Meta) {
    const existing = await findSupplierById(this.db, id);
    if (!existing) throw appError.notFound('Supplier tidak ditemukan.');
    const patch: Partial<typeof suppliersTable.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.phone !== undefined) patch.phone = normalizeNullableText(input.phone) ?? null;
    if (input.address !== undefined) patch.address = normalizeNullableText(input.address) ?? null;
    if (input.notes !== undefined) patch.notes = normalizeNullableText(input.notes) ?? null;
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    try {
      const updated = await updateSupplierRow(this.db, id, patch);
      if (!updated) throw appError.notFound('Supplier tidak ditemukan.');
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'supplier.update',
          entityType: 'supplier',
          entityId: updated.id,
          metadata: {
            name: updated.name,
            changed_fields: Object.keys(input),
            before: {
              name: existing.name,
              phone: existing.phone,
              address: existing.address,
              notes: existing.notes,
              is_active: existing.isActive,
            },
            after: {
              name: updated.name,
              phone: updated.phone,
              address: updated.address,
              notes: updated.notes,
              is_active: updated.isActive,
            },
          },
          ipAddress: meta?.ipAddress ?? null,
        },
        this.db,
      );
      const withCount = await findSupplierById(this.db, id);
      return toSupplierDto(withCount ?? { ...updated, receiptsCount: existing.receiptsCount });
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateSupplier();
      throw error;
    }
  }

  async deleteSupplier(actorId: string, id: string, meta?: Meta) {
    return this.db.transaction(async (tx) => {
      const existing = await findSupplierByIdForUpdate(tx, id);
      if (!existing) throw appError.notFound('Supplier tidak ditemukan.');
      const receiptsCount = await countReceiptsForSupplier(tx, id);
      if (receiptsCount > 0) {
        const updated = await updateSupplierRow(tx, id, { isActive: false });
        if (!updated) throw appError.notFound('Supplier tidak ditemukan.');
        await this.systemService.recordAudit(
          {
            actorId,
            action: 'supplier.deactivate',
            entityType: 'supplier',
            entityId: updated.id,
            metadata: {
              name: existing.name,
              action: 'deactivated',
              receipts_count: receiptsCount,
            },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        return { id: updated.id, action: 'deactivated' as const, is_active: false };
      }
      await deleteSupplierRow(tx, id);
      await this.systemService.recordAudit(
        {
          actorId,
          action: 'supplier.delete',
          entityType: 'supplier',
          entityId: id,
          metadata: { action: 'deleted', name: existing.name },
          ipAddress: meta?.ipAddress ?? null,
        },
        tx,
      );
      return { id, action: 'deleted' as const, is_active: false };
    });
  }

  async listCatalogItems(
    filters: CatalogItemListFilters,
    roleCode: string,
    pagination: { limit: number; offset: number },
  ) {
    const effectiveFilters: CatalogItemListFilters = { ...filters };
    if (roleCode !== 'owner') {
      effectiveFilters.isActive = true;
    }
    const { rows, total } = await listCatalogItemRows(this.db, effectiveFilters, pagination);
    return { rows: rows.map((item) => toCatalogItemDto(item, roleCode === 'owner')), total };
  }

  async getCatalogItem(id: string, roleCode: string) {
    const item = await findCatalogItemWithCategory(this.db, id);
    if (!item) throw appError.notFound('Item katalog tidak ditemukan.');
    if (roleCode !== 'owner' && !item.isActive) {
      throw appError.notFound('Item katalog tidak ditemukan.');
    }
    return toCatalogItemDto(item, roleCode === 'owner');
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
    const isService = input.type === 'service';
    if (!isService) {
      if (input.cost_price !== undefined && input.cost_price !== null) {
        throw appError.validation(
          'Harga modal sparepart dihitung otomatis dari Stok Masuk.',
          [{ field: 'cost_price' }],
        );
      }
      if (input.stock_qty !== undefined && input.stock_qty !== 0) {
        throw appError.validation(
          'Stok awal sparepart hanya dapat dicatat melalui Stok Masuk.',
          [{ field: 'stock_qty' }],
        );
      }
    }
    await this.ensureCategoryExists(this.db, input.category_id);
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
        costPrice: isService ? (input.cost_price ?? null) : null,
        stockQty: isService ? null : 0,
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
          metadata: {
            name: row.name,
            type: row.type,
            sku: row.sku,
            unit: row.unit,
            sell_price: row.sellPrice,
            cost_price: row.costPrice,
            after: {
              name: row.name,
              sku: row.sku,
              unit: row.unit,
              sell_price: row.sellPrice,
              cost_price: row.costPrice,
              min_stock: row.minStock,
              is_active: row.isActive,
            },
          },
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
    if (input.type !== undefined) {
      throw appError.validation('Tipe item katalog tidak dapat diubah.', [{ field: 'type' }]);
    }
    if (input.stock_qty !== undefined) {
      throw appError.validation(
        'Stok sparepart hanya dapat diubah melalui Stok Masuk.',
        [{ field: 'stock_qty' }],
      );
    }
    if (existing.type === 'part' && input.cost_price !== undefined) {
      throw appError.validation(
        'Harga modal sparepart dihitung otomatis dari Stok Masuk.',
        [{ field: 'cost_price' }],
      );
    }
    if (input.category_id !== undefined) {
      await this.ensureCategoryExists(this.db, input.category_id);
    }
    const patch: Partial<typeof catalogItemsTable.$inferInsert> = {};
    if (input.category_id !== undefined) patch.categoryId = input.category_id;
    if (input.sku !== undefined) patch.sku = normalizeNullableText(input.sku) ?? null;
    if (input.name !== undefined) patch.name = input.name;
    if (input.unit !== undefined) patch.unit = input.unit;
    if (input.sell_price !== undefined) patch.sellPrice = input.sell_price;
    if (input.cost_price !== undefined && existing.type === 'service') {
      patch.costPrice = input.cost_price;
    }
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
          metadata: {
            name: updated.name,
            sku: updated.sku,
            changed_fields: Object.keys(input),
            before: {
              name: existing.name,
              sku: existing.sku,
              unit: existing.unit,
              sell_price: existing.sellPrice,
              cost_price: existing.costPrice,
              min_stock: existing.minStock,
              description: existing.description,
              is_active: existing.isActive,
            },
            after: {
              name: updated.name,
              sku: updated.sku,
              unit: updated.unit,
              sell_price: updated.sellPrice,
              cost_price: updated.costPrice,
              min_stock: updated.minStock,
              description: updated.description,
              is_active: updated.isActive,
            },
          },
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
        metadata: {
          name: existing.name,
          is_active: isActive,
          before: { is_active: existing.isActive },
          after: { is_active: updated.isActive },
        },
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
    const { rows, total } = await listStockInReceiptRows(this.db, filters, pagination);
    const items = await listStockInItemsByReceiptIds(
      this.db,
      rows.map((row) => row.id),
    );
    const itemsByReceipt = new Map<string, StockInItemWithCatalog[]>();
    for (const item of items) {
      const bucket = itemsByReceipt.get(item.receiptId);
      if (bucket) bucket.push(item);
      else itemsByReceipt.set(item.receiptId, [item]);
    }
    const names = await this.getUserNames(rows.map((row) => row.createdBy));
    return {
      rows: rows.map((receipt) =>
        buildStockInListDto(
          receipt,
          itemsByReceipt.get(receipt.id) ?? [],
          names.get(receipt.createdBy) ?? 'Pengguna',
        ),
      ),
      total,
    };
  }

  async getStockIn(id: string) {
    const receipt = await findStockInReceiptById(this.db, id);
    if (!receipt) throw appError.notFound('Nota stok masuk tidak ditemukan.');
    const items = await listStockInItemsByReceiptIds(this.db, [receipt.id]);
    const names = await this.getUserNames([receipt.createdBy]);
    return buildStockInDetailDto(receipt, items, names.get(receipt.createdBy) ?? 'Pengguna');
  }

  private canonicalStockInPayload(input: CreateStockInInput) {
    return {
      supplier_id: input.supplier_id ?? null,
      reference_no: normalizeNullableText(input.reference_no) ?? null,
      notes: normalizeNullableText(input.notes) ?? null,
      received_at: input.received_at ? new Date(input.received_at).toISOString() : null,
      items: input.items.map((item) => ({
        catalog_item_id: item.catalog_item_id,
        quantity: item.quantity,
        unit_cost: item.unit_cost ?? null,
      })),
    };
  }

  private async resolveStockInReplay(existing: StockInReceiptRow, payloadHash: string) {
    if (existing.idempotencyPayloadHash !== payloadHash) {
      throw appError.idempotencyConflict();
    }
    return { created: false, receipt: await this.getStockIn(existing.id) };
  }

  async createStockIn(
    actorId: string,
    input: CreateStockInInput,
    rawIdempotencyKey?: string,
    meta?: Meta,
  ) {
    const idempotencyKey =
      rawIdempotencyKey && rawIdempotencyKey.trim().length > 0
        ? rawIdempotencyKey.trim()
        : null;
    if (idempotencyKey && idempotencyKey.length > 64) {
      throw appError.validation('Idempotency-Key maksimal 64 karakter.', [
        { field: 'Idempotency-Key' },
      ]);
    }
    const payloadHash = sha256Hex(canonicalJson(this.canonicalStockInPayload(input)));

    if (idempotencyKey) {
      const existing = await findStockInReceiptByIdempotencyKey(this.db, idempotencyKey);
      if (existing) return this.resolveStockInReplay(existing, payloadHash);
    }

    const duplicateDetails: ErrorDetail[] = [];
    const seenIds = new Set<string>();
    input.items.forEach((item, index) => {
      if (seenIds.has(item.catalog_item_id)) {
        duplicateDetails.push({
          field: `items[${index}].catalog_item_id`,
          message: 'Sparepart yang sama tidak boleh muncul lebih dari satu baris.',
          item_id: item.catalog_item_id,
        });
      }
      seenIds.add(item.catalog_item_id);
    });
    if (duplicateDetails.length > 0) {
      throw appError.validation(
        'Terdapat sparepart duplikat dalam satu nota stok masuk.',
        duplicateDetails,
      );
    }

    const receivedAt = input.received_at ? new Date(input.received_at) : new Date();
    type StockInOutcome =
      | { kind: 'replay'; receipt: StockInReceiptRow }
      | { kind: 'created'; receiptId: string };

    try {
      const outcome: StockInOutcome = await this.db.transaction(async (tx) => {
        // Re-check early so a retry still replays even if master data (e.g. supplier)
        // changed after the original request committed.
        if (idempotencyKey) {
          const existingInTx = await findStockInReceiptByIdempotencyKey(tx, idempotencyKey);
          if (existingInTx) return { kind: 'replay', receipt: existingInTx };
        }

        let supplierId: string | null = null;
        let supplierName: string | null = null;
        if (input.supplier_id !== undefined && input.supplier_id !== null) {
          const supplier = await findSupplierByIdForUpdate(tx, input.supplier_id);
          if (!supplier || !supplier.isActive) {
            throw appError.validation('Supplier yang dipilih tidak ditemukan atau nonaktif.', [
              { field: 'supplier_id' },
            ]);
          }
          supplierId = supplier.id;
          supplierName = supplier.name;
        }

        const sortedIds = [...seenIds].sort();
        const locked = await lockCatalogItemsForUpdate(tx, sortedIds);

        // Re-check after acquiring row locks: a concurrent request with the same
        // Idempotency-Key may have committed while this transaction waited.
        if (idempotencyKey) {
          const existingInTx = await findStockInReceiptByIdempotencyKey(tx, idempotencyKey);
          if (existingInTx) return { kind: 'replay', receipt: existingInTx };
        }

        const byId = new Map(locked.map((item) => [item.id, item]));

        const invalidDetails: ErrorDetail[] = [];
        input.items.forEach((item, index) => {
          const catalogItem = byId.get(item.catalog_item_id);
          if (!catalogItem) {
            invalidDetails.push({
              field: `items[${index}].catalog_item_id`,
              message: 'Item katalog tidak ditemukan.',
              item_id: item.catalog_item_id,
            });
            return;
          }
          if (catalogItem.type !== 'part') {
            invalidDetails.push({
              field: `items[${index}].catalog_item_id`,
              message: 'Stok masuk hanya dapat dicatat untuk item bertipe sparepart.',
              item_id: item.catalog_item_id,
              item_name: catalogItem.name,
            });
          }
        });
        if (invalidDetails.length > 0) {
          throw appError.validation('Terdapat baris stok masuk yang tidak valid.', invalidDetails);
        }

        const baseTime = new Date();
        const itemLines = input.items.map((item, index) => {
          const catalogItem = byId.get(item.catalog_item_id);
          if (!catalogItem) throw new Error('Locked catalog item is missing');
          const previousStockQty = catalogItem.stockQty ?? 0;
          const previousCostPrice = catalogItem.costPrice;
          const unitCost = item.unit_cost ?? null;
          const newStockQty = previousStockQty + item.quantity;
          const newCostPrice = calculateWeightedAverageCost(
            previousStockQty,
            previousCostPrice,
            item.quantity,
            unitCost,
          );
          const lineTotal = unitCost === null ? null : item.quantity * unitCost;
          return {
            catalogItem,
            quantity: item.quantity,
            unitCost,
            lineTotal,
            previousStockQty,
            newStockQty,
            previousCostPrice,
            newCostPrice,
            createdAt: new Date(baseTime.getTime() + index),
          };
        });
        const totalCost = itemLines.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0);

        const now = new Date();
        const prefix = `SIN-${wibInvoiceDate(receivedAt)}-`;
        const maxReceipt = await getMaxReceiptNumberForPrefix(tx, prefix);
        let nextSequence = 1;
        if (maxReceipt) {
          const tail = Number(maxReceipt.slice(prefix.length));
          if (Number.isFinite(tail) && tail >= 0) nextSequence = tail + 1;
        }
        const receiptNumber = `${prefix}${String(nextSequence).padStart(4, '0')}`;

        const receipt = await insertStockInReceipt(tx, {
          receiptNumber,
          supplierId,
          supplierName,
          referenceNo: normalizeNullableText(input.reference_no) ?? null,
          notes: normalizeNullableText(input.notes) ?? null,
          totalCost,
          receivedAt,
          createdBy: actorId,
          idempotencyKey,
          idempotencyPayloadHash: idempotencyKey ? payloadHash : null,
          createdAt: now,
        });
        if (!receipt) throw new Error('Failed to create stock-in receipt');

        await insertStockInItems(
          tx,
          itemLines.map((line) => ({
            receiptId: receipt.id,
            catalogItemId: line.catalogItem.id,
            quantity: line.quantity,
            unitCost: line.unitCost,
            lineTotal: line.lineTotal,
            previousStockQty: line.previousStockQty,
            newStockQty: line.newStockQty,
            previousCostPrice: line.previousCostPrice,
            newCostPrice: line.newCostPrice,
            createdAt: line.createdAt,
          })),
        );

        for (const line of itemLines) {
          const updated = await setCatalogItemStockAndCost(tx, line.catalogItem.id, {
            stockQty: line.newStockQty,
            costPrice: line.newCostPrice,
          });
          if (!updated) throw new Error('Failed to update catalog item stock');
        }

        await this.systemService.recordAudit(
          {
            actorId,
            action: 'stock_in.create',
            entityType: 'stock_in_receipt',
            entityId: receipt.id,
            metadata: {
              receipt_number: receipt.receiptNumber,
              items_count: itemLines.length,
              total_quantity: itemLines.reduce((sum, line) => sum + line.quantity, 0),
              total_cost: totalCost,
              items: itemLines.map((line) => ({
                catalog_item_id: line.catalogItem.id,
                item_name: line.catalogItem.name,
                quantity: line.quantity,
                stock_before: line.previousStockQty,
                stock_after: line.newStockQty,
                cost_price_before: line.previousCostPrice,
                cost_price_after: line.newCostPrice,
              })),
              before: {
                items: itemLines.map((line) => ({
                  catalog_item_id: line.catalogItem.id,
                  name: line.catalogItem.name,
                  stock_qty: line.previousStockQty,
                  cost_price: line.previousCostPrice,
                })),
              },
              after: {
                items: itemLines.map((line) => ({
                  catalog_item_id: line.catalogItem.id,
                  name: line.catalogItem.name,
                  stock_qty: line.newStockQty,
                  cost_price: line.newCostPrice,
                })),
              },
            },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        return { kind: 'created', receiptId: receipt.id };
      });

      if (outcome.kind === 'replay') {
        return this.resolveStockInReplay(outcome.receipt, payloadHash);
      }
      return { created: true, receipt: await this.getStockIn(outcome.receiptId) };
    } catch (error) {
      if (
        idempotencyKey &&
        isPgUniqueViolation(error, ['stock_in_receipts_idempotency_key_unique'])
      ) {
        const existing = await findStockInReceiptByIdempotencyKey(this.db, idempotencyKey);
        if (existing) return this.resolveStockInReplay(existing, payloadHash);
        throw appError.idempotencyConflict();
      }
      throw error;
    }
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
