import type { Database, DbExecutor } from '../../db/client';
import { appError, AppError } from '../../lib/errors';
import { isPgUniqueViolation } from '../../lib/http';
import { normalizePlate, formatPlate } from '../../lib/plate';
import { normalizePhone } from '../../lib/phone';
import type { SystemService } from '../system/service';
import type { customers as customersTable, vehicles as vehiclesTable } from './schema';
import type { PosService } from '../pos/service';
import type {
  CreateCustomerInput,
  CreateVehicleInput,
  UpdateCustomerInput,
  UpdateVehicleInput,
} from './dto';
import {
  findCustomerById,
  findCustomersByIds,
  findVehicleById,
  findVehiclesByIds,
  findVehicleWithCustomer,
  insertCustomer,
  insertVehicle,
  listCustomerRows,
  listVehicleRowsWithCustomer,
  listVehiclesByCustomerIds,
  searchCustomerIdsByQuery,
  searchVehicleIdsByQuery,
  updateCustomerRow,
  updateVehicleOdometerIfGreater,
  updateVehicleRow,
  type CustomerListFilters,
  type CustomerRow,
  type VehicleListFilters,
  type VehicleRow,
} from './repository';

type Meta = { ipAddress?: string | null };

export type VehicleHistoryTransaction = {
  id: string;
  invoice_number: string;
  transacted_at: string;
  odometer_km: number | null;
  status: 'completed' | 'voided';
  payment_method: 'cash' | 'qris' | 'transfer' | 'card';
  total_amount: number;
  notes: string | null;
  void_reason: string | null;
  items: Array<{
    item_type: 'service' | 'part';
    item_name: string;
    item_unit: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
};

export type VehicleHistoryResult = {
  summary: {
    total_visits: number;
    total_spent: number;
    last_visit_at: string | null;
  };
  transactions: VehicleHistoryTransaction[];
  total: number;
};

function normalizeNullable(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function toVehicleFull(row: VehicleRow) {
  return {
    id: row.id,
    customer_id: row.customerId,
    plate_number: row.plateNumber,
    plate_normalized: row.plateNormalized,
    brand: row.brand,
    model: row.model,
    year: row.year,
    color: row.color,
    last_odometer_km: row.lastOdometerKm,
    notes: row.notes,
    is_active: row.isActive,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function toVehicleListDto(row: VehicleRow & {
  customerName: string;
  customerPhone: string | null;
}) {
  return {
    id: row.id,
    customer_id: row.customerId,
    customer_name: row.customerName,
    customer_phone: row.customerPhone,
    plate_number: row.plateNumber,
    plate_normalized: row.plateNormalized,
    brand: row.brand,
    model: row.model,
    year: row.year,
    color: row.color,
    last_odometer_km: row.lastOdometerKm,
    notes: row.notes,
    is_active: row.isActive,
  };
}

export class CrmService {
  constructor(
    private readonly db: Database,
    private readonly systemService: SystemService,
    private readonly getPos: () => PosService,
  ) {}

  async listCustomers(filters: CustomerListFilters, pagination: { limit: number; offset: number }) {
    const { rows, total } = await listCustomerRows(this.db, filters, pagination);
    const ids = rows.map((row) => row.id);
    const [vehicles, stats] = await Promise.all([
      listVehiclesByCustomerIds(this.db, ids),
      this.getPos().getCompletedStatsForCustomers(ids),
    ]);
    const mapped = rows.map((row) => {
      const stat = stats.get(row.id);
      return {
        ...this.baseCustomer(row),
        transaction_count: stat?.count ?? 0,
        total_spent: stat?.spent ?? 0,
        last_transaction_at: stat?.lastAt ? stat.lastAt.toISOString() : null,
        vehicles: vehicles
          .filter((vehicle) => vehicle.customerId === row.id)
          .map((vehicle) => ({
            id: vehicle.id,
            plate_number: vehicle.plateNumber,
            brand: vehicle.brand,
            model: vehicle.model,
          })),
      };
    });
    return { rows: mapped, total };
  }

  private baseCustomer(row: CustomerRow) {
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      phone_normalized: row.phoneNormalized,
      notes: row.notes,
      is_active: row.isActive,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  }

  async getCustomer(id: string) {
    const row = await findCustomerById(this.db, id);
    if (!row) throw appError.notFound('Pelanggan tidak ditemukan.');
    const [vehicles, stats] = await Promise.all([
      listVehiclesByCustomerIds(this.db, [id]),
      this.getPos().getCompletedStatsForCustomers([id]),
    ]);
    const stat = stats.get(id);
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      notes: row.notes,
      is_active: row.isActive,
      transaction_count: stat?.count ?? 0,
      total_spent: stat?.spent ?? 0,
      last_transaction_at: stat?.lastAt ? stat.lastAt.toISOString() : null,
      vehicles: vehicles.map(toVehicleFull),
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  }

  private async insertVehicleRow(
    executor: DbExecutor,
    customerId: string,
    input: {
      plate_number: string;
      brand: string;
      model: string;
      year?: number | null;
      color?: string | null;
      last_odometer_km?: number | null;
      notes?: string | null;
    },
  ): Promise<VehicleRow> {
    const plateNormalized = normalizePlate(input.plate_number);
    if (plateNormalized.length === 0) {
      throw appError.validation('Plat nomor tidak valid.', [{ field: 'plate_number' }]);
    }
    return insertVehicle(executor, {
      customerId,
      plateNumber: formatPlate(input.plate_number),
      plateNormalized,
      brand: input.brand,
      model: input.model,
      year: input.year ?? null,
      color: normalizeNullable(input.color) ?? null,
      lastOdometerKm: input.last_odometer_km ?? null,
      notes: normalizeNullable(input.notes) ?? null,
    });
  }

  async createCustomer(actorId: string, input: CreateCustomerInput, meta?: Meta) {
    let customerId: string;
    try {
      customerId = await this.db.transaction(async (tx) => {
        const phone = normalizeNullable(input.phone) ?? null;
        const customer = await insertCustomer(tx, {
          name: input.name,
          phone,
          phoneNormalized: normalizePhone(phone),
          notes: normalizeNullable(input.notes) ?? null,
          isActive: input.is_active ?? true,
        });
        await this.systemService.recordAudit(
          {
            actorId,
            action: 'customer.create',
            entityType: 'customer',
            entityId: customer.id,
            metadata: { name: customer.name },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        if (input.initial_vehicle) {
          const vehicle = await this.insertVehicleRow(tx, customer.id, input.initial_vehicle);
          await this.systemService.recordAudit(
            {
              actorId,
              action: 'vehicle.create',
              entityType: 'vehicle',
              entityId: vehicle.id,
              metadata: {
                customer_id: customer.id,
                plate_normalized: vehicle.plateNormalized,
                plate_number: vehicle.plateNumber,
              },
              ipAddress: meta?.ipAddress ?? null,
            },
            tx,
          );
        }
        return customer.id;
      });
    } catch (error) {
      if (isPgUniqueViolation(error, ['vehicles_plate_normalized_unique'])) {
        throw appError.duplicatePlate();
      }
      throw error;
    }
    return this.getCustomer(customerId);
  }

  async updateCustomer(actorId: string, id: string, input: UpdateCustomerInput, meta?: Meta) {
    const existing = await findCustomerById(this.db, id);
    if (!existing) throw appError.notFound('Pelanggan tidak ditemukan.');
    const patch: Partial<typeof customersTable.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.phone !== undefined) {
      const phone = normalizeNullable(input.phone) ?? null;
      patch.phone = phone;
      patch.phoneNormalized = normalizePhone(phone);
    }
    if (input.notes !== undefined) patch.notes = normalizeNullable(input.notes) ?? null;
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    const updated = await updateCustomerRow(this.db, id, patch);
    if (!updated) throw appError.notFound('Pelanggan tidak ditemukan.');
    await this.systemService.recordAudit({
      actorId,
      action: 'customer.update',
      entityType: 'customer',
      entityId: updated.id,
      metadata: {
        name: updated.name,
        changed_fields: Object.keys(input),
        before: {
          name: existing.name,
          phone: existing.phone,
          notes: existing.notes,
          is_active: existing.isActive,
        },
        after: {
          name: updated.name,
          phone: updated.phone,
          notes: updated.notes,
          is_active: updated.isActive,
        },
      },
      ipAddress: meta?.ipAddress ?? null,
    });
    return this.getCustomer(id);
  }

  async listVehicles(
    filters: VehicleListFilters,
    pagination: { limit: number; offset: number },
  ) {
    const { rows, total } = await listVehicleRowsWithCustomer(this.db, filters, pagination);
    return { rows: rows.map(toVehicleListDto), total };
  }

  async getVehicle(id: string) {
    const row = await findVehicleWithCustomer(this.db, id);
    if (!row) throw appError.notFound('Kendaraan tidak ditemukan.');
    return {
      ...toVehicleListDto(row),
      customer: {
        id: row.customerId,
        name: row.customerName,
        phone: row.customerPhone,
      },
    };
  }

  async createVehicle(actorId: string, input: CreateVehicleInput, meta?: Meta) {
    try {
      const created = await this.db.transaction(async (tx) => {
        const customer = await findCustomerById(tx, input.customer_id);
        if (!customer) {
          throw appError.validation('Pelanggan yang dipilih tidak ditemukan.', [
            { field: 'customer_id' },
          ]);
        }
        const vehicle = await this.insertVehicleRow(tx, input.customer_id, input);
        await this.systemService.recordAudit(
          {
            actorId,
            action: 'vehicle.create',
            entityType: 'vehicle',
            entityId: vehicle.id,
            metadata: {
              customer_id: input.customer_id,
              plate_normalized: vehicle.plateNormalized,
              plate_number: vehicle.plateNumber,
            },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        return vehicle;
      });
      const row = await findVehicleWithCustomer(this.db, created.id);
      if (!row) throw appError.notFound('Kendaraan tidak ditemukan.');
      return toVehicleListDto(row);
    } catch (error) {
      if (isPgUniqueViolation(error, ['vehicles_plate_normalized_unique'])) {
        throw appError.duplicatePlate();
      }
      if (error instanceof AppError) throw error;
      throw error;
    }
  }

  async updateVehicle(actorId: string, id: string, input: UpdateVehicleInput, meta?: Meta) {
    const existing = await findVehicleById(this.db, id);
    if (!existing) throw appError.notFound('Kendaraan tidak ditemukan.');
    const patch: Partial<typeof vehiclesTable.$inferInsert> = {};
    if (input.plate_number !== undefined) {
      const normalized = normalizePlate(input.plate_number);
      if (normalized.length === 0) {
        throw appError.validation('Plat nomor tidak valid.', [{ field: 'plate_number' }]);
      }
      patch.plateNumber = formatPlate(input.plate_number);
      patch.plateNormalized = normalized;
    }
    if (input.brand !== undefined) patch.brand = input.brand;
    if (input.model !== undefined) patch.model = input.model;
    if (input.year !== undefined) patch.year = input.year;
    if (input.color !== undefined) patch.color = normalizeNullable(input.color) ?? null;
    if (input.last_odometer_km !== undefined) patch.lastOdometerKm = input.last_odometer_km;
    if (input.notes !== undefined) patch.notes = normalizeNullable(input.notes) ?? null;
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    try {
      const updated = await updateVehicleRow(this.db, id, patch);
      if (!updated) throw appError.notFound('Kendaraan tidak ditemukan.');
      await this.systemService.recordAudit({
        actorId,
        action: 'vehicle.update',
        entityType: 'vehicle',
        entityId: updated.id,
        metadata: {
          plate_number: updated.plateNumber,
          changed_fields: Object.keys(input),
          before: {
            plate_number: existing.plateNumber,
            brand: existing.brand,
            model: existing.model,
            year: existing.year,
            color: existing.color,
            last_odometer_km: existing.lastOdometerKm,
            notes: existing.notes,
            is_active: existing.isActive,
          },
          after: {
            plate_number: updated.plateNumber,
            brand: updated.brand,
            model: updated.model,
            year: updated.year,
            color: updated.color,
            last_odometer_km: updated.lastOdometerKm,
            notes: updated.notes,
            is_active: updated.isActive,
          },
        },
        ipAddress: meta?.ipAddress ?? null,
      });
      const row = await findVehicleWithCustomer(this.db, id);
      if (!row) throw appError.notFound('Kendaraan tidak ditemukan.');
      return toVehicleListDto(row);
    } catch (error) {
      if (isPgUniqueViolation(error, ['vehicles_plate_normalized_unique'])) {
        throw appError.duplicatePlate();
      }
      throw error;
    }
  }

  async getVehicleHistory(
    id: string,
    options: { includeVoided: boolean; limit: number; offset: number },
  ) {
    const row = await findVehicleWithCustomer(this.db, id);
    if (!row) throw appError.notFound('Kendaraan tidak ditemukan.');
    const history = await this.getPos().getVehicleHistory(
      id,
      options.includeVoided,
      { limit: options.limit, offset: options.offset },
    );
    return {
      vehicle: {
        id: row.id,
        plate_number: row.plateNumber,
        plate_normalized: row.plateNormalized,
        brand: row.brand,
        model: row.model,
        year: row.year,
        color: row.color,
        last_odometer_km: row.lastOdometerKm,
        notes: row.notes,
        customer: {
          id: row.customerId,
          name: row.customerName,
          phone: row.customerPhone,
        },
      },
      summary: history.summary,
      transactions: history.transactions,
      total: history.total,
    };
  }

  // ---- Service interface for other modules ----

  async getCustomerBrief(executor: DbExecutor, id: string) {
    const row = await findCustomerById(executor, id);
    return row ? { id: row.id, name: row.name, phone: row.phone, notes: row.notes } : null;
  }

  async getVehicleBrief(executor: DbExecutor, id: string) {
    const row = await findVehicleById(executor, id);
    return row
      ? {
          id: row.id,
          customer_id: row.customerId,
          plate_number: row.plateNumber,
          plate_normalized: row.plateNormalized,
          brand: row.brand,
          model: row.model,
          year: row.year,
          color: row.color,
          last_odometer_km: row.lastOdometerKm,
          notes: row.notes,
        }
      : null;
  }

  async getCustomersBriefMap(ids: string[]) {
    const rows = await findCustomersByIds(this.db, ids);
    return new Map(
      rows.map((row) => [row.id, { id: row.id, name: row.name, phone: row.phone, notes: row.notes }]),
    );
  }

  async getVehiclesBriefMap(ids: string[]) {
    const rows = await findVehiclesByIds(this.db, ids);
    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          customer_id: row.customerId,
          plate_number: row.plateNumber,
          plate_normalized: row.plateNormalized,
          brand: row.brand,
          model: row.model,
          year: row.year,
          color: row.color,
          last_odometer_km: row.lastOdometerKm,
          notes: row.notes,
        },
      ]),
    );
  }

  async searchIdsByQuery(q: string): Promise<{ customerIds: string[]; vehicleIds: string[] }> {
    const [customerIds, directVehicleIds] = await Promise.all([
      searchCustomerIdsByQuery(this.db, q),
      searchVehicleIdsByQuery(this.db, q),
    ]);
    const vehicles = await listVehiclesByCustomerIds(this.db, customerIds);
    const vehicleIds = new Set([...directVehicleIds, ...vehicles.map((row) => row.id)]);
    return { customerIds, vehicleIds: [...vehicleIds] };
  }

  async findVehicleForTransaction(executor: DbExecutor, id: string): Promise<VehicleRow | null> {
    return findVehicleById(executor, id);
  }

  async updateVehicleOdometer(
    executor: DbExecutor,
    vehicleId: string,
    odometerKm: number,
  ): Promise<void> {
    await updateVehicleOdometerIfGreater(executor, vehicleId, odometerKm);
  }
}
