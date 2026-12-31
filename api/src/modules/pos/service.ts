import type { Database } from '../../db/client';
import { appError, type ErrorDetail } from '../../lib/errors';
import { canonicalJson, sha256Hex } from '../../lib/canonical-json';
import { isPgUniqueViolation } from '../../lib/http';
import { INT4_MAX } from '../../lib/validation';
import { wibInvoiceDate } from '../../lib/time';
import { calculateRoundingAdjustment, payableAmount } from '../../lib/rounding';
import type { AuthUser } from '../../types';
import type { AuthService } from '../auth/service';
import type { CatalogService } from '../catalog/service';
import type { CrmService, VehicleHistoryResult } from '../crm/service';
import type { SystemService } from '../system/service';
import type {
  CreateTransactionInput,
  CreateTransactionItemInput,
} from './dto';
import {
  aggregateItemsForRange,
  byPaymentMethodForRange,
  countPartItemRows,
  countVoidedInRange,
  dailyTrendForRange,
  findTransactionById,
  findTransactionByIdempotencyKey,
  getCompletedStatsByCustomerIds,
  getMaxInvoiceNumberForPrefix,
  getVehicleHistorySummary,
  insertTransaction,
  itemRevenueByTypeForRange,
  insertTransactionItems,
  itemCountsByTransactionIds,
  listTransactionItemsByTransactionIds,
  listTransactionRows,
  listVehicleTransactionRows,
  lockTransactionForUpdate,
  recentTransactionRows,
  summarizeCompletedRange,
  sumPartQuantitiesForTransaction,
  topItemsForRange,
  updateTransactionToVoid,
  type TransactionItemRow,
  type TransactionListFilters,
  type TransactionRow,
} from './repository';

type Meta = { ipAddress?: string | null };

const PAYMENT_METHOD_ORDER = ['cash', 'qris', 'transfer', 'card'] as const;

function toDateOrNull(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeNullableText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function toItemDto(item: TransactionItemRow, includeCost: boolean) {
  return {
    id: item.id,
    catalog_item_id: item.catalogItemId,
    item_type: item.itemType,
    item_name: item.itemName,
    item_unit: item.itemUnit,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    unit_cost: includeCost ? item.unitCost : null,
    line_total: item.lineTotal,
    notes: item.notes,
  };
}

export class PosService {
  constructor(
    private readonly db: Database,
    private readonly catalog: CatalogService,
    private readonly crm: CrmService,
    private readonly system: SystemService,
    private readonly auth: AuthService,
  ) {}

  async getCompletedStatsForCustomers(ids: string[]) {
    const rows = await getCompletedStatsByCustomerIds(this.db, ids);
    const map = new Map<string, { count: number; spent: number; lastAt: Date | null }>();
    for (const row of rows) {
      if (!row.customerId) continue;
      map.set(row.customerId, {
        count: row.count,
        spent: Number(row.spent ?? 0),
        lastAt: toDateOrNull(row.lastAt),
      });
    }
    return map;
  }

  async getVehicleHistory(
    vehicleId: string,
    includeVoided: boolean,
    pagination: { limit: number; offset: number },
  ): Promise<VehicleHistoryResult> {
    const [summary, list] = await Promise.all([
      getVehicleHistorySummary(this.db, vehicleId),
      listVehicleTransactionRows(this.db, vehicleId, includeVoided, pagination),
    ]);
    const items = await listTransactionItemsByTransactionIds(
      this.db,
      list.rows.map((row) => row.id),
    );
    const itemsByTx = new Map<string, TransactionItemRow[]>();
    for (const item of items) {
      const bucket = itemsByTx.get(item.transactionId) ?? [];
      bucket.push(item);
      itemsByTx.set(item.transactionId, bucket);
    }
    return {
      summary: {
        total_visits: summary.totalVisits,
        total_spent: summary.totalSpent,
        last_visit_at: summary.lastAt ? summary.lastAt.toISOString() : null,
      },
      transactions: list.rows.map((row) => ({
        id: row.id,
        invoice_number: row.invoiceNumber,
        transacted_at: row.transactedAt.toISOString(),
        odometer_km: row.odometerKm,
        status: row.status,
        payment_method: row.paymentMethod,
        total_amount: row.totalAmount,
        notes: row.notes,
        void_reason: row.voidReason,
        items: (itemsByTx.get(row.id) ?? []).map((item) => ({
          item_type: item.itemType,
          item_name: item.itemName,
          item_unit: item.itemUnit,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          line_total: item.lineTotal,
        })),
      })),
      total: list.total,
    };
  }

  async getTransactionDetail(id: string, roleCode: string) {
    const row = await findTransactionById(this.db, id);
    if (!row) throw appError.notFound('Transaksi tidak ditemukan.');
    return this.buildDetail(row, roleCode);
  }

  private async buildDetail(row: TransactionRow, roleCode: string) {
    const [items, customer, vehicle, usersMap, workshop] = await Promise.all([
      listTransactionItemsByTransactionIds(this.db, [row.id]),
      row.customerId ? this.crm.getCustomerBrief(this.db, row.customerId) : Promise.resolve(null),
      row.vehicleId ? this.crm.getVehicleBrief(this.db, row.vehicleId) : Promise.resolve(null),
      this.auth.getUsersBriefByIds([row.cashierId]),
      this.system.getSettings(),
    ]);
    const cashier = usersMap.get(row.cashierId) ?? null;
    return {
      id: row.id,
      invoice_number: row.invoiceNumber,
      customer_id: row.customerId,
      vehicle_id: row.vehicleId,
      odometer_km: row.odometerKm,
      subtotal: row.subtotal,
      discount_amount: row.discountAmount,
      tax_amount: row.taxAmount,
      total_amount: row.totalAmount,
      rounding_adjustment: row.roundingAdjustment,
      payment_method: row.paymentMethod,
      paid_amount: row.paidAmount,
      change_amount: row.changeAmount,
      status: row.status,
      notes: row.notes,
      void_reason: row.voidReason,
      voided_at: row.voidedAt ? row.voidedAt.toISOString() : null,
      voided_by: row.voidedBy,
      cashier_id: row.cashierId,
      transacted_at: row.transactedAt.toISOString(),
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
      items: items.map((item) => toItemDto(item, roleCode === 'owner')),
      customer,
      vehicle,
      cashier,
      workshop,
    };
  }

  async listTransactions(
    filters: TransactionListFilters,
    pagination: { limit: number; offset: number },
  ) {
    let qCustomerIds: string[] | undefined;
    let qVehicleIds: string[] | undefined;
    if (filters.q) {
      const search = await this.crm.searchIdsByQuery(filters.q);
      qCustomerIds = search.customerIds;
      qVehicleIds = search.vehicleIds;
    }
    const { rows, total } = await listTransactionRows(
      this.db,
      { ...filters, qCustomerIds, qVehicleIds },
      pagination,
    );
    const ids = rows.map((row) => row.id);
    const [itemCounts, customerMap, vehicleMap, userMap] = await Promise.all([
      itemCountsByTransactionIds(this.db, ids),
      this.crm.getCustomersBriefMap(
        rows.map((row) => row.customerId).filter((value): value is string => Boolean(value)),
      ),
      this.crm.getVehiclesBriefMap(
        rows.map((row) => row.vehicleId).filter((value): value is string => Boolean(value)),
      ),
      this.auth.getUsersBriefByIds([...new Set(rows.map((row) => row.cashierId))]),
    ]);
    const mapped = rows.map((row) => ({
      id: row.id,
      invoice_number: row.invoiceNumber,
      transacted_at: row.transactedAt.toISOString(),
      status: row.status,
      payment_method: row.paymentMethod,
      subtotal: row.subtotal,
      discount_amount: row.discountAmount,
      tax_amount: row.taxAmount,
      total_amount: row.totalAmount,
      rounding_adjustment: row.roundingAdjustment,
      paid_amount: row.paidAmount,
      change_amount: row.changeAmount,
      notes: row.notes,
      void_reason: row.voidReason,
      voided_at: row.voidedAt ? row.voidedAt.toISOString() : null,
      customer_id: row.customerId,
      customer_name: row.customerId ? (customerMap.get(row.customerId)?.name ?? null) : null,
      vehicle_id: row.vehicleId,
      plate_number: row.vehicleId ? (vehicleMap.get(row.vehicleId)?.plate_number ?? null) : null,
      cashier_id: row.cashierId,
      cashier_name: userMap.get(row.cashierId)?.name ?? null,
      item_count: itemCounts.get(row.id) ?? 0,
    }));
    return { rows: mapped, total };
  }

  private canonicalPayload(input: CreateTransactionInput) {
    return {
      customer_id: input.customer_id ?? null,
      vehicle_id: input.vehicle_id ?? null,
      odometer_km: input.odometer_km ?? null,
      discount_amount: input.discount_amount ?? 0,
      payment_method: input.payment_method,
      paid_amount: input.paid_amount ?? null,
      notes: normalizeNullableText(input.notes) ?? null,
      items: input.items.map((item) => ({
        catalog_item_id: item.catalog_item_id,
        quantity: item.quantity,
        notes: normalizeNullableText(item.notes) ?? null,
      })),
    };
  }

  private async resolveIdempotentReplay(
    existing: TransactionRow,
    payloadHash: string,
    roleCode: string,
  ) {
    if (existing.idempotencyPayloadHash !== payloadHash) {
      throw appError.idempotencyConflict();
    }
    return { created: false, transaction: await this.buildDetail(existing, roleCode) };
  }

  async createTransaction(
    actor: AuthUser,
    input: CreateTransactionInput,
    rawIdempotencyKey: string | undefined,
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
    const payloadHash = sha256Hex(canonicalJson(this.canonicalPayload(input)));

    if (idempotencyKey) {
      const existing = await findTransactionByIdempotencyKey(this.db, idempotencyKey);
      if (existing) return this.resolveIdempotentReplay(existing, payloadHash, actor.roleCode);
    }

    type TransactionOutcome =
      | { kind: 'replay'; transaction: TransactionRow }
      | { kind: 'created'; transaction: TransactionRow };

    try {
      const outcome: TransactionOutcome = await this.db.transaction(async (tx) => {
        const settingsRow = await this.system.lockSettingsRow(tx);

        // Re-check after acquiring the settings lock: a concurrent request with the
        // same Idempotency-Key may have committed while this transaction waited.
        // This must happen before stock validation so retries replay instead of
        // failing with INSUFFICIENT_STOCK after the first request consumed stock.
        if (idempotencyKey) {
          const existingInTx = await findTransactionByIdempotencyKey(tx, idempotencyKey);
          if (existingInTx) return { kind: 'replay', transaction: existingInTx };
        }

        let customerId = input.customer_id ?? null;
        if (input.vehicle_id) {
          const vehicle = await this.crm.findVehicleForTransaction(tx, input.vehicle_id);
          if (!vehicle) {
            throw appError.validation('Kendaraan yang dipilih tidak ditemukan.', [
              { field: 'vehicle_id' },
            ]);
          }
          if (customerId && customerId !== vehicle.customerId) {
            throw appError.validation(
              'customer_id tidak sesuai dengan pemilik kendaraan yang dipilih.',
              [{ field: 'customer_id' }],
            );
          }
          if (!customerId) customerId = vehicle.customerId;
        } else if (customerId) {
          const customer = await this.crm.getCustomerBrief(tx, customerId);
          if (!customer) {
            throw appError.validation('Pelanggan yang dipilih tidak ditemukan.', [
              { field: 'customer_id' },
            ]);
          }
        }

        const uniqueIds = [...new Set(input.items.map((item) => item.catalog_item_id))].sort();
        const locked = await this.catalog.lockItemsForUpdate(tx, uniqueIds);
        const byId = new Map(locked.map((item) => [item.id, item]));

        const missingDetails: ErrorDetail[] = [];
        input.items.forEach((item, index) => {
          if (!byId.has(item.catalog_item_id)) {
            missingDetails.push({
              field: `items[${index}].catalog_item_id`,
              message: 'Item katalog tidak ditemukan.',
              item_id: item.catalog_item_id,
            });
          }
        });
        if (missingDetails.length > 0) {
          throw appError.validation('Item katalog tidak ditemukan.', missingDetails);
        }

        const aggregate = new Map<string, { quantity: number; firstIndex: number }>();
        input.items.forEach((item, index) => {
          const prev = aggregate.get(item.catalog_item_id);
          if (prev) {
            prev.quantity += item.quantity;
          } else {
            aggregate.set(item.catalog_item_id, {
              quantity: item.quantity,
              firstIndex: index,
            });
          }
        });

        const inactiveDetails: ErrorDetail[] = [];
        const stockDetails: ErrorDetail[] = [];
        for (const [itemId, agg] of aggregate) {
          const catalogItem = byId.get(itemId);
          if (!catalogItem) continue;
          if (!catalogItem.isActive) {
            inactiveDetails.push({
              field: `items[${agg.firstIndex}].catalog_item_id`,
              message: 'Item katalog nonaktif tidak dapat dijual.',
              item_id: itemId,
              item_name: catalogItem.name,
            });
            continue;
          }
          if (catalogItem.type === 'part') {
            const available = catalogItem.stockQty ?? 0;
            if (available < agg.quantity) {
              stockDetails.push({
                field: `items[${agg.firstIndex}].quantity`,
                item_id: itemId,
                item_name: catalogItem.name,
                requested: agg.quantity,
                available,
              });
            }
          }
        }
        if (inactiveDetails.length > 0) {
          throw appError.validation('Item katalog nonaktif tidak dapat dijual.', inactiveDetails);
        }
        if (stockDetails.length > 0) {
          throw appError.insufficientStock('Stok sparepart tidak mencukupi.', stockDetails);
        }

        const lineItems = input.items.map((item: CreateTransactionItemInput) => {
          const catalogItem = byId.get(item.catalog_item_id);
          if (!catalogItem) throw appError.validation('Item katalog tidak ditemukan.');
          const unitPrice = catalogItem.sellPrice;
          return {
            catalogItemId: catalogItem.id,
            itemType: catalogItem.type,
            itemName: catalogItem.name,
            itemUnit: catalogItem.unit,
            quantity: item.quantity,
            unitPrice,
            unitCost: catalogItem.costPrice,
            lineTotal: item.quantity * unitPrice,
            notes: item.notes ?? null,
          };
        });
        const subtotal = lineItems.reduce((sum, item) => sum + item.lineTotal, 0);
        const discountAmount = input.discount_amount ?? 0;
        if (discountAmount > subtotal) {
          throw appError.validation('Diskon tidak boleh melebihi subtotal.', [
            { field: 'discount_amount' },
          ]);
        }
        const taxAmount = Math.round(
          ((subtotal - discountAmount) * settingsRow.taxRatePercent) / 100,
        );
        const totalAmount = subtotal - discountAmount + taxAmount;
        const roundingAdjustment = calculateRoundingAdjustment(totalAmount, input.payment_method, {
          enabled: settingsRow.cashRoundingEnabled,
          unit: settingsRow.cashRoundingUnit,
          mode: settingsRow.cashRoundingMode as 'nearest' | 'down' | 'up',
        });
        const payable = payableAmount(totalAmount, roundingAdjustment);
        if (
          lineItems.some((item) => item.lineTotal > INT4_MAX) ||
          subtotal > INT4_MAX ||
          taxAmount > INT4_MAX ||
          totalAmount > INT4_MAX ||
          payable > INT4_MAX ||
          payable < 0
        ) {
          throw appError.validation('Total transaksi melebihi batas maksimum.', [
            { field: 'items' },
          ]);
        }

        let paidAmount: number;
        let changeAmount: number;
        if (input.payment_method === 'cash') {
          if (input.paid_amount === undefined || input.paid_amount === null) {
            throw appError.invalidPaymentAmount('Nominal bayar tunai wajib diisi.');
          }
          if (input.paid_amount < payable) {
            throw appError.invalidPaymentAmount();
          }
          paidAmount = input.paid_amount;
          changeAmount = paidAmount - payable;
        } else {
          paidAmount = totalAmount;
          changeAmount = 0;
        }

        for (const [itemId, agg] of aggregate) {
          const catalogItem = byId.get(itemId);
          if (catalogItem?.type === 'part') {
            const nextStock = await this.catalog.decrementPartStock(tx, itemId, agg.quantity);
            if (nextStock === null || nextStock < 0) {
              throw appError.insufficientStock('Stok sparepart tidak mencukupi.');
            }
          }
        }

        const now = new Date();
        const invoicePrefix = `INV-${wibInvoiceDate(now)}-`;
        const maxInvoice = await getMaxInvoiceNumberForPrefix(tx, invoicePrefix);
        let nextSequence = 1;
        if (maxInvoice) {
          const tail = Number(maxInvoice.slice(invoicePrefix.length));
          if (Number.isFinite(tail) && tail >= 0) nextSequence = tail + 1;
        }
        const invoiceNumber = `${invoicePrefix}${String(nextSequence).padStart(4, '0')}`;

        const transaction = await insertTransaction(tx, {
          invoiceNumber,
          idempotencyKey,
          idempotencyPayloadHash: idempotencyKey ? payloadHash : null,
          customerId,
          vehicleId: input.vehicle_id ?? null,
          odometerKm: input.odometer_km ?? null,
          subtotal,
          discountAmount,
          taxAmount,
          totalAmount,
          roundingAdjustment,
          paymentMethod: input.payment_method,
          paidAmount,
          changeAmount,
          status: 'completed',
          notes: normalizeNullableText(input.notes) ?? null,
          cashierId: actor.id,
          transactedAt: now,
        });

        await insertTransactionItems(
          tx,
          lineItems.map((item, index) => ({
            transactionId: transaction.id,
            catalogItemId: item.catalogItemId,
            itemType: item.itemType,
            itemName: item.itemName,
            itemUnit: item.itemUnit,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            unitCost: item.unitCost,
            lineTotal: item.lineTotal,
            notes: normalizeNullableText(item.notes) ?? null,
            createdAt: new Date(now.getTime() + index),
          })),
        );

        if (input.vehicle_id && input.odometer_km !== undefined && input.odometer_km !== null) {
          await this.crm.updateVehicleOdometer(tx, input.vehicle_id, input.odometer_km);
        }

        await this.system.recordAudit(
          {
            actorId: actor.id,
            action: 'transaction.create',
            entityType: 'transaction',
            entityId: transaction.id,
            metadata: {
              invoice_number: invoiceNumber,
              total_amount: totalAmount,
              rounding_adjustment: roundingAdjustment,
              payment_method: input.payment_method,
              item_count: input.items.length,
            },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );

        return { kind: 'created', transaction };
      });

      if (outcome.kind === 'replay') {
        return this.resolveIdempotentReplay(outcome.transaction, payloadHash, actor.roleCode);
      }
      return {
        created: true,
        transaction: await this.buildDetail(outcome.transaction, actor.roleCode),
      };
    } catch (error) {
      if (
        idempotencyKey &&
        isPgUniqueViolation(error, ['transactions_idempotency_key_unique'])
      ) {
        const existing = await findTransactionByIdempotencyKey(this.db, idempotencyKey);
        if (existing) return this.resolveIdempotentReplay(existing, payloadHash, actor.roleCode);
        throw appError.idempotencyConflict();
      }
      throw error;
    }
  }

  async voidTransaction(actor: AuthUser, id: string, voidReason: string, meta?: Meta) {
    return this.db.transaction(async (tx) => {
      const existing = await lockTransactionForUpdate(tx, id);
      if (!existing) throw appError.notFound('Transaksi tidak ditemukan.');
      if (existing.status === 'voided') throw appError.alreadyVoided();

      const grouped = await sumPartQuantitiesForTransaction(tx, id);
      const partGroups = grouped.filter((row) => row.itemType === 'part');
      const partItemIds = [...new Set(partGroups.map((row) => row.catalogItemId))].sort();
      if (partItemIds.length > 0) {
        await this.catalog.lockItemsForUpdate(tx, partItemIds);
      }
      for (const group of partGroups) {
        await this.catalog.incrementPartStock(tx, group.catalogItemId, group.quantity);
      }
      const restockedItemsCount = await countPartItemRows(tx, id);
      const now = new Date();
      const updated = await updateTransactionToVoid(tx, id, {
        voidReason,
        voidedAt: now,
        voidedBy: actor.id,
      });
      if (!updated) throw appError.notFound('Transaksi tidak ditemukan.');

      await this.system.recordAudit(
        {
          actorId: actor.id,
          action: 'transaction.void',
          entityType: 'transaction',
          entityId: updated.id,
          metadata: {
            invoice_number: updated.invoiceNumber,
            void_reason: voidReason,
            restocked_items_count: restockedItemsCount,
            before: {
              status: existing.status,
              void_reason: existing.voidReason,
              voided_at: existing.voidedAt ? existing.voidedAt.toISOString() : null,
            },
            after: {
              status: updated.status,
              void_reason: voidReason,
              voided_at: (updated.voidedAt ?? now).toISOString(),
              restocked_items_count: restockedItemsCount,
            },
          },
          ipAddress: meta?.ipAddress ?? null,
        },
        tx,
      );

      return {
        id: updated.id,
        invoice_number: updated.invoiceNumber,
        status: 'voided' as const,
        void_reason: voidReason,
        voided_at: (updated.voidedAt ?? now).toISOString(),
        restocked_items_count: restockedItemsCount,
      };
    });
  }

  // ---- Service interface for reports ----

  async getDayAggregates(start: Date, endExclusive: Date) {
    const [completed, items] = await Promise.all([
      summarizeCompletedRange(this.db, start, endExclusive),
      aggregateItemsForRange(this.db, start, endExclusive),
    ]);
    return {
      revenue: completed.total,
      transactionsCount: completed.count,
      estimatedGrossProfit: items.netRevenue - items.cogs,
    };
  }

  async getRecentTransactions(limit = 5) {
    const rows = await recentTransactionRows(this.db, limit);
    const [customerMap, vehicleMap] = await Promise.all([
      this.crm.getCustomersBriefMap(
        rows.map((row) => row.customerId).filter((id): id is string => Boolean(id)),
      ),
      this.crm.getVehiclesBriefMap(
        rows.map((row) => row.vehicleId).filter((id): id is string => Boolean(id)),
      ),
    ]);
    return rows.map((row) => ({
      id: row.id,
      invoice_number: row.invoiceNumber,
      plate_number: row.vehicleId ? (vehicleMap.get(row.vehicleId)?.plate_number ?? null) : null,
      customer_name: row.customerId ? (customerMap.get(row.customerId)?.name ?? null) : null,
      total_amount: row.totalAmount,
      payment_method: row.paymentMethod,
      status: row.status,
      transacted_at: row.transactedAt.toISOString(),
    }));
  }

  async getReportAggregates(start: Date, endExclusive: Date) {
    const [completed, voidedCount, items, methods, trend, topServices, topParts, itemTypeRevenue] =
      await Promise.all([
        summarizeCompletedRange(this.db, start, endExclusive),
        countVoidedInRange(this.db, start, endExclusive),
        aggregateItemsForRange(this.db, start, endExclusive),
        byPaymentMethodForRange(this.db, start, endExclusive),
        dailyTrendForRange(this.db, start, endExclusive),
        topItemsForRange(this.db, start, endExclusive, 'service'),
        topItemsForRange(this.db, start, endExclusive, 'part'),
        itemRevenueByTypeForRange(this.db, start, endExclusive),
      ]);
    const itemTypeRevenueMap = new Map(itemTypeRevenue.map((row) => [row.itemType, Number(row.revenue)]));

    const methodMap = new Map(methods.map((row) => [row.method, row]));
    const byPaymentMethod = PAYMENT_METHOD_ORDER.map((method) => {
      const row = methodMap.get(method);
      return {
        method,
        transactions: row?.transactions ?? 0,
        total_amount: Number(row?.total ?? 0),
        rounding_adjustment: Number(row?.rounding ?? 0),
      };
    });

    return {
      summary: {
        total_subtotal: completed.subtotal,
        total_discount: completed.discount,
        total_tax: completed.tax,
        total_revenue: completed.total,
        completed_transactions: completed.count,
        voided_transactions: voidedCount,
        average_ticket: completed.count > 0 ? Math.floor(completed.total / completed.count) : 0,
        total_recorded_cogs: items.cogs,
        estimated_gross_profit: items.netRevenue - items.cogs,
        items_without_cost_count: items.withoutCost,
        total_rounding_adjustment: completed.rounding,
      },
      by_payment_method: byPaymentMethod,
      daily_trend: trend.map((row) => ({
        date: row.date,
        transactions: row.transactions,
        revenue: Number(row.revenue),
      })),
      top_services: topServices.map((row) => ({
        catalog_item_id: row.catalogItemId,
        name: row.name,
        quantity_sold: row.quantitySold,
        revenue: Number(row.revenue),
      })),
      top_parts: topParts.map((row) => ({
        catalog_item_id: row.catalogItemId,
        name: row.name,
        quantity_sold: row.quantitySold,
        revenue: Number(row.revenue),
      })),
      total_service_revenue: itemTypeRevenueMap.get('service') ?? 0,
      total_part_revenue: itemTypeRevenueMap.get('part') ?? 0,
    };
  }
}
