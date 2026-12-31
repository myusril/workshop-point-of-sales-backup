import { ApiError, type AuthSession, type CatalogItem, type ChangePasswordInput, type ChangePasswordResult, type CreateCustomerInput, type CreateTransactionInput, type CreateVehicleInput, type Customer, type DashboardSummary, type HistoryTransactionItem, type PaymentBreakdown, type TransactionDetail, type TransactionListItem, type TransactionQuery, type UpdateCustomerInput, type UpdateVehicleInput, type User, type Vehicle, type VehicleHistory, type WorkshopSettings } from "./types";
import type { ApiAdapter, LoginResult, VoidResult } from "./adapter";
import { createMockDatabase, vehicleDisplayName, type MockCustomer, type MockDatabase, type MockTransaction, type MockUser, type MockVehicle } from "./mock-db";
import { formatPlate, getWibParts, normalizePlate, PAYMENT_METHODS, paymentMethodLabel, type PaymentMethod } from "../lib/format";
import { permissionEntriesForRole } from "../lib/permissions";
import { calculateRoundingAdjustment, payableAmount } from "../lib/rounding";

interface MockAdapterOptions {
  now?: () => Date;
  settings?: Partial<WorkshopSettings>;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function wibDateKey(input: string | Date): string {
  const p = getWibParts(input);
  return `${p.year}-${String(p.monthIndex + 1).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function roundTax(subtotalAfterDiscount: number, percent: number): number {
  if (!percent || percent <= 0) return 0;
  return Math.round((subtotalAfterDiscount * percent) / 100);
}

let activeRestoreMockUser: ((userId: string) => boolean) | null = null;

export function restoreMockUser(userId: string): boolean {
  return activeRestoreMockUser ? activeRestoreMockUser(userId) : false;
}

export function createMockAdapter(options: MockAdapterOptions = {}): ApiAdapter {
  const db: MockDatabase = createMockDatabase(options.now);
  if (options.settings) Object.assign(db.settings, options.settings);
  const now = options.now ?? (() => new Date());
  let currentUser: MockUser | null = null;

  activeRestoreMockUser = (userId: string) => {
    const user = db.users.find((row) => row.id === userId && row.is_active);
    if (!user) return false;
    currentUser = user;
    return true;
  };

  function toAuthUser(user: MockUser): User {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      role_id: user.role === "owner" ? "role-owner" : "role-cashier",
      role_code: user.role === "owner" ? "owner" : "cashier",
      role_name: user.role === "owner" ? "Owner" : "Kasir",
      permissions: permissionEntriesForRole(user.role),
      is_active: true,
    };
  }

  function findVehicleForCustomer(vehicleId: string | null, customerId: string | null): MockVehicle | null {
    if (!vehicleId) return null;
    const vehicle = db.vehicles.find((v) => v.id === vehicleId && v.is_active);
    if (!vehicle) throw new ApiError("Kendaraan tidak ditemukan.", "VALIDATION_ERROR", 400, [{ field: "vehicle_id" }]);
    if (customerId && vehicle.customer_id !== customerId) {
      throw new ApiError("Pelanggan tidak sesuai dengan pemilik kendaraan.", "VALIDATION_ERROR", 400, [{ field: "customer_id" }]);
    }
    return vehicle;
  }

  function buildTransactionDetail(trx: MockTransaction): TransactionDetail {
    const customer = db.customers.find((c) => c.id === trx.customer_id) ?? null;
    const vehicle = db.vehicles.find((v) => v.id === trx.vehicle_id) ?? null;
    const cashier = db.users.find((u) => u.id === trx.cashier_id) ?? null;
    return {
      ...clone(trx),
      rounding_adjustment: trx.rounding_adjustment ?? 0,
      customer: customer
        ? { id: customer.id, name: customer.name, phone: customer.phone, notes: customer.notes }
        : null,
      vehicle: vehicle
        ? {
            id: vehicle.id,
            plate_number: vehicle.plate_number,
            plate_normalized: vehicle.plate_normalized,
            brand: vehicle.brand,
            model: vehicle.model,
            year: vehicle.year,
            color: vehicle.color,
            last_odometer_km: vehicle.last_odometer_km,
            notes: vehicle.notes,
          }
        : null,
      cashier: cashier ? { id: cashier.id, name: cashier.name, username: cashier.username } : null,
      workshop: clone(db.settings),
    };
  }

  function buildTransactionListItem(trx: MockTransaction): TransactionListItem {
    const customer = db.customers.find((c) => c.id === trx.customer_id) ?? null;
    const vehicle = db.vehicles.find((v) => v.id === trx.vehicle_id) ?? null;
    const cashier = db.users.find((u) => u.id === trx.cashier_id) ?? null;
    return {
      id: trx.id,
      invoice_number: trx.invoice_number,
      transacted_at: trx.transacted_at,
      status: trx.status,
      payment_method: trx.payment_method,
      subtotal: trx.subtotal,
      discount_amount: trx.discount_amount,
      tax_amount: trx.tax_amount,
      total_amount: trx.total_amount,
      rounding_adjustment: trx.rounding_adjustment ?? 0,
      paid_amount: trx.paid_amount,
      change_amount: trx.change_amount,
      notes: trx.notes,
      void_reason: trx.void_reason,
      voided_at: trx.voided_at,
      customer_id: trx.customer_id,
      customer_name: customer?.name ?? null,
      vehicle_id: trx.vehicle_id,
      plate_number: vehicle?.plate_number ?? null,
      vehicle_label: vehicle ? vehicleDisplayName(vehicle) : null,
      cashier_id: trx.cashier_id,
      cashier_name: cashier?.name ?? null,
      item_count: trx.items.reduce((sum, item) => sum + item.quantity, 0),
    };
  }

  function buildCustomer(customer: MockCustomer): Customer {
    const vehicles = db.vehicles
      .filter((v) => v.customer_id === customer.id && v.is_active)
      .map((v) => ({ id: v.id, plate_number: v.plate_number, brand: v.brand, model: v.model }));
    const completed = db.transactions.filter(
      (t) => t.customer_id === customer.id && t.status === "completed",
    );
    const sorted = db.transactions
      .filter((t) => t.customer_id === customer.id)
      .sort((a, b) => b.transacted_at.localeCompare(a.transacted_at));
    return {
      ...clone(customer),
      vehicles,
      transaction_count: completed.length,
      total_spent: completed.reduce((sum, t) => sum + t.total_amount, 0),
      last_transaction_at: sorted[0]?.transacted_at ?? null,
    };
  }

  function listTransactionsMatching(query: TransactionQuery = {}): TransactionListItem[] {
    const q = (query.q ?? "").trim().toLowerCase();
    const compactPlate = normalizePlate(query.q ?? "");
    return db.transactions
      .filter((trx) => {
        if (query.from && wibDateKey(trx.transacted_at) < query.from) return false;
        if (query.to && wibDateKey(trx.transacted_at) > query.to) return false;
        if (query.payment_method && trx.payment_method !== query.payment_method) return false;
        if (query.status && trx.status !== query.status) return false;
        if (query.customer_id && trx.customer_id !== query.customer_id) return false;
        if (query.vehicle_id && trx.vehicle_id !== query.vehicle_id) return false;
        if (!q) return true;
        const item = buildTransactionListItem(trx);
        const haystack = [item.invoice_number, item.customer_name ?? "", item.plate_number ?? "", item.plate_number ? normalizePlate(item.plate_number) : ""]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q) || (compactPlate.length > 0 && haystack.includes(compactPlate.toLowerCase()));
      })
      .sort((a, b) => b.transacted_at.localeCompare(a.transacted_at))
      .map(buildTransactionListItem);
  }

  function paginateRows<T>(rows: T[], params: { page?: number; limit?: number }) {
    const limit = Math.min(100, Math.max(1, Math.trunc(params.limit ?? 20)));
    const page = Math.max(1, Math.trunc(params.page ?? 1));
    const total = rows.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    return {
      data: rows.slice(start, start + limit),
      meta: { page, limit, total, total_pages: totalPages },
    };
  }

  function validatePlate(plate: string, excludeVehicleId?: string): string {
    const normalized = normalizePlate(plate);
    if (normalized.length < 4) {
      throw new ApiError("Plat nomor tidak valid.", "VALIDATION_ERROR", 400, [{ field: "plate_number" }]);
    }
    const duplicate = db.vehicles.find((v) => v.plate_normalized === normalized && v.id !== excludeVehicleId);
    if (duplicate) {
      throw new ApiError("Plat nomor sudah terdaftar.", "DUPLICATE_PLATE", 409, [{ field: "plate_number" }]);
    }
    return normalized;
  }

  const adapter: ApiAdapter = {
    mode: "mock",

    async login(username: string, password: string, _deviceInfo: string): Promise<LoginResult> {
      void _deviceInfo;
      const user = db.users.find((u) => u.username === username.trim());
      if (!user || user.password !== password) {
        throw new ApiError("Username atau kata sandi salah.", "UNAUTHORIZED", 401);
      }
      if (!user.is_active) {
        throw new ApiError("Akun dinonaktifkan. Hubungi Owner/Admin.", "UNAUTHORIZED", 401);
      }
      currentUser = user;
      const authUser: User = toAuthUser(user);
      const session: AuthSession = {
        access_token: `mock-access-${user.id}`,
        refresh_token: `mock-refresh-${user.id}`,
        expires_in: 900,
        user: authUser,
      };
      return { session, user: session.user };
    },

    async me(): Promise<User> {
      if (!currentUser) throw new ApiError("Sesi berakhir, silakan masuk kembali.", "UNAUTHORIZED", 401);
      return toAuthUser(currentUser);
    },

    async logout(_refreshToken: string): Promise<void> {
      void _refreshToken;
      currentUser = null;
    },

    async changePassword(input: ChangePasswordInput): Promise<ChangePasswordResult> {
      if (!currentUser) {
        throw new ApiError("Sesi berakhir, silakan masuk kembali.", "UNAUTHORIZED", 401);
      }
      const user = db.users.find((row) => row.id === currentUser?.id);
      if (!user) throw new ApiError("Sesi berakhir, silakan masuk kembali.", "UNAUTHORIZED", 401);
      if (!input.current_password) {
        throw new ApiError("Kata sandi saat ini wajib diisi.", "VALIDATION_ERROR", 400, [{ field: "current_password" }]);
      }
      if (user.password !== input.current_password) {
        throw new ApiError("Kata sandi saat ini tidak sesuai.", "VALIDATION_ERROR", 400, [{ field: "current_password" }]);
      }
      if (!input.new_password || input.new_password.length < 8) {
        throw new ApiError("Kata sandi baru minimal 8 karakter.", "VALIDATION_ERROR", 400, [{ field: "new_password" }]);
      }
      if (input.confirm_password !== undefined && input.confirm_password !== input.new_password) {
        throw new ApiError("Konfirmasi kata sandi baru tidak sesuai.", "VALIDATION_ERROR", 400, [{ field: "confirm_password" }]);
      }
      if (input.new_password === input.current_password) {
        throw new ApiError("Kata sandi baru harus berbeda dari kata sandi saat ini.", "VALIDATION_ERROR", 400, [{ field: "new_password" }]);
      }
      user.password = input.new_password;
      currentUser = null;
      return { changed: true };
    },

    async getDashboard(): Promise<DashboardSummary> {
      const todayKey = wibDateKey(now());
      const todays = db.transactions.filter((t) => wibDateKey(t.transacted_at) === todayKey);
      const completed = todays.filter((t) => t.status === "completed");
      const voided = todays.filter((t) => t.status === "voided");
      const lowStock = db.catalogItems.filter(
        (item) =>
          item.is_active &&
          item.type === "part" &&
          item.min_stock !== null &&
          item.stock_qty !== null &&
          item.stock_qty <= item.min_stock,
      );
      const breakdown: PaymentBreakdown[] = PAYMENT_METHODS.map((method) => {
        const list = completed.filter((t) => t.payment_method === method);
        return {
          method,
          total_amount: list.reduce((sum, t) => sum + t.total_amount, 0),
          transactions: list.length,
        };
      });
      const recentSource = (todays.length > 0 ? todays : db.transactions)
        .slice()
        .sort((a, b) => b.transacted_at.localeCompare(a.transacted_at))
        .slice(0, 5);
      return {
        date: todayKey,
        today_revenue: completed.reduce((sum, t) => sum + t.total_amount, 0),
        today_transactions_count: completed.length,
        today_completed_count: completed.length,
        today_voided_count: voided.length,
        low_stock_count: lowStock.length,
        low_stock_items: lowStock.map((item) => ({
          id: item.id,
          name: item.name,
          stock_qty: item.stock_qty ?? 0,
          min_stock: item.min_stock ?? 0,
          unit: item.unit,
        })),
        recent_transactions: recentSource.map((trx) => {
          const customer = db.customers.find((c) => c.id === trx.customer_id) ?? null;
          const vehicle = db.vehicles.find((v) => v.id === trx.vehicle_id) ?? null;
          return {
            id: trx.id,
            invoice_number: trx.invoice_number,
            plate_number: vehicle?.plate_number ?? null,
            customer_name: customer?.name ?? null,
            vehicle_label: vehicle ? vehicleDisplayName(vehicle) : null,
            total_amount: trx.total_amount,
            payment_method: trx.payment_method,
            status: trx.status,
            transacted_at: trx.transacted_at,
          };
        }),
        payment_breakdown: breakdown,
      };
    },

    async getCatalogItems(params = {}): Promise<CatalogItem[]> {
      const q = (params.q ?? "").trim().toLowerCase();
      return db.catalogItems
        .filter((item) => item.is_active)
        .filter((item) => (params.type ? item.type === params.type : true))
        .filter((item) =>
          params.low_stock
            ? item.type === "part" && item.min_stock !== null && item.stock_qty !== null && item.stock_qty <= item.min_stock
            : true,
        )
        .filter((item) => {
          if (!q) return true;
          return item.name.toLowerCase().includes(q) || (item.sku ?? "").toLowerCase().includes(q);
        })
        .map((item) => ({
          ...clone(item),
          is_low_stock:
            item.type === "part" && item.min_stock !== null && item.stock_qty !== null && item.stock_qty <= item.min_stock,
        }));
    },

    async getCustomers(q = ""): Promise<Customer[]> {
      const needle = q.trim().toLowerCase();
      const compactNeedle = normalizePlate(q);
      return db.customers
        .filter((c) => c.is_active)
        .filter((customer) => {
          if (!needle) return true;
          const vehicles = db.vehicles.filter((v) => v.customer_id === customer.id);
          const haystack = [customer.name, customer.phone ?? "", ...vehicles.flatMap((v) => [v.plate_number, v.plate_normalized, v.brand, v.model])]
            .join(" ")
            .toLowerCase();
          const plateMatch = compactNeedle.length > 0 && vehicles.some((v) => v.plate_normalized.includes(compactNeedle));
          return haystack.includes(needle) || plateMatch;
        })
        .map(buildCustomer);
    },

    async createCustomer(input: CreateCustomerInput): Promise<Customer> {
      const name = input.name.trim();
      if (name.length < 2) throw new ApiError("Nama pelanggan wajib diisi.", "VALIDATION_ERROR", 400, [{ field: "name" }]);
      let plateNormalized: string | null = null;
      if (input.initial_vehicle) {
        if (!input.initial_vehicle.plate_number?.trim()) {
          throw new ApiError("Plat nomor wajib diisi.", "VALIDATION_ERROR", 400, [{ field: "plate_number" }]);
        }
        plateNormalized = validatePlate(input.initial_vehicle.plate_number);
      }
      db.counters.customer += 1;
      const customer: MockCustomer = {
        id: `cust-new-${db.counters.customer}`,
        name,
        phone: input.phone?.trim() || null,
        notes: input.notes?.trim() || null,
        is_active: true,
        created_at: now().toISOString(),
      };
      db.customers.push(customer);
      if (input.initial_vehicle && plateNormalized) {
        db.counters.vehicle += 1;
        db.vehicles.push({
          id: `veh-new-${db.counters.vehicle}`,
          customer_id: customer.id,
          plate_number: formatPlate(input.initial_vehicle.plate_number),
          plate_normalized: plateNormalized,
          brand: input.initial_vehicle.brand.trim() || "-",
          model: input.initial_vehicle.model.trim() || "-",
          year: input.initial_vehicle.year ?? null,
          color: input.initial_vehicle.color?.trim() || null,
          last_odometer_km: input.initial_vehicle.last_odometer_km ?? null,
          notes: null,
          is_active: true,
        });
      }
      return buildCustomer(customer);
    },

    async updateCustomer(id: string, input: UpdateCustomerInput): Promise<Customer> {
      const customer = db.customers.find((c) => c.id === id);
      if (!customer) throw new ApiError("Pelanggan tidak ditemukan.", "NOT_FOUND", 404);
      if (input.name !== undefined) {
        if (input.name.trim().length < 2) throw new ApiError("Nama pelanggan wajib diisi.", "VALIDATION_ERROR", 400, [{ field: "name" }]);
        customer.name = input.name.trim();
      }
      if (input.phone !== undefined) customer.phone = input.phone?.trim() || null;
      if (input.notes !== undefined) customer.notes = input.notes?.trim() || null;
      return buildCustomer(customer);
    },

    async getVehicles(q = ""): Promise<Vehicle[]> {
      const needle = q.trim().toLowerCase();
      const compact = normalizePlate(q);
      return db.vehicles
        .filter((v) => v.is_active)
        .filter((vehicle) => {
          if (!needle) return true;
          const customer = db.customers.find((c) => c.id === vehicle.customer_id);
          const haystack = [vehicle.plate_number, vehicle.plate_normalized, vehicle.brand, vehicle.model, customer?.name ?? "", customer?.phone ?? ""]
            .join(" ")
            .toLowerCase();
          const plateMatch = compact.length > 0 && vehicle.plate_normalized.includes(compact);
          return haystack.includes(needle) || plateMatch;
        })
        .map((vehicle) => {
          const customer = db.customers.find((c) => c.id === vehicle.customer_id);
          return {
            ...clone(vehicle),
            customer_name: customer?.name ?? null,
            customer_phone: customer?.phone ?? null,
          };
        });
    },

    async getVehicle(id: string): Promise<Vehicle> {
      const vehicle = db.vehicles.find((v) => v.id === id);
      if (!vehicle) throw new ApiError("Kendaraan tidak ditemukan.", "NOT_FOUND", 404);
      const customer = db.customers.find((c) => c.id === vehicle.customer_id);
      return { ...clone(vehicle), customer_name: customer?.name ?? null, customer_phone: customer?.phone ?? null };
    },

    async getVehicleHistory(id: string, params: { page?: number; limit?: number } = {}): Promise<VehicleHistory> {
      const vehicle = db.vehicles.find((v) => v.id === id);
      if (!vehicle) throw new ApiError("Kendaraan tidak ditemukan.", "NOT_FOUND", 404);
      const customer = db.customers.find((c) => c.id === vehicle.customer_id) ?? null;
      const list = db.transactions
        .filter((t) => t.vehicle_id === id)
        .sort((a, b) => b.transacted_at.localeCompare(a.transacted_at));
      const completed = list.filter((t) => t.status === "completed");
      const page = paginateRows(list, params);
      return {
        vehicle: {
          id: vehicle.id,
          plate_number: vehicle.plate_number,
          brand: vehicle.brand,
          model: vehicle.model,
          year: vehicle.year,
          color: vehicle.color,
          last_odometer_km: vehicle.last_odometer_km,
          customer: customer ? { id: customer.id, name: customer.name, phone: customer.phone } : null,
        },
        summary: {
          total_visits: completed.length,
          total_spent: completed.reduce((sum, t) => sum + t.total_amount, 0),
          last_visit_at: completed[0]?.transacted_at ?? null,
        },
        transactions: page.data.map((t) => ({
          id: t.id,
          invoice_number: t.invoice_number,
          transacted_at: t.transacted_at,
          odometer_km: t.odometer_km,
          status: t.status,
          payment_method: t.payment_method,
          total_amount: t.total_amount,
          notes: t.notes,
          void_reason: t.void_reason,
          cashier_name: db.users.find((u) => u.id === t.cashier_id)?.name ?? null,
          items: t.items.map<HistoryTransactionItem>((item) => ({
            item_type: item.item_type,
            item_name: item.item_name,
            item_unit: item.item_unit,
            quantity: item.quantity,
            unit_price: item.unit_price,
            line_total: item.line_total,
          })),
        })),
        meta: page.meta,
      };
    },

    async createVehicle(input: CreateVehicleInput): Promise<Vehicle> {
      const customer = db.customers.find((c) => c.id === input.customer_id);
      if (!customer) throw new ApiError("Pelanggan tidak ditemukan.", "VALIDATION_ERROR", 400, [{ field: "customer_id" }]);
      if (!input.plate_number?.trim()) throw new ApiError("Plat nomor wajib diisi.", "VALIDATION_ERROR", 400, [{ field: "plate_number" }]);
      const normalized = validatePlate(input.plate_number);
      db.counters.vehicle += 1;
      const vehicle: MockVehicle = {
        id: `veh-new-${db.counters.vehicle}`,
        customer_id: customer.id,
        plate_number: formatPlate(input.plate_number),
        plate_normalized: normalized,
        brand: input.brand.trim() || "-",
        model: input.model.trim() || "-",
        year: input.year ?? null,
        color: input.color?.trim() || null,
        last_odometer_km: input.last_odometer_km ?? null,
        notes: input.notes?.trim() || null,
        is_active: true,
      };
      db.vehicles.push(vehicle);
      return { ...clone(vehicle), customer_name: customer.name, customer_phone: customer.phone };
    },

    async updateVehicle(id: string, input: UpdateVehicleInput): Promise<Vehicle> {
      const vehicle = db.vehicles.find((v) => v.id === id);
      if (!vehicle) throw new ApiError("Kendaraan tidak ditemukan.", "NOT_FOUND", 404);
      if (input.plate_number !== undefined) {
        const normalized = validatePlate(input.plate_number, id);
        vehicle.plate_number = formatPlate(input.plate_number);
        vehicle.plate_normalized = normalized;
      }
      if (input.brand !== undefined) vehicle.brand = input.brand.trim() || "-";
      if (input.model !== undefined) vehicle.model = input.model.trim() || "-";
      if (input.year !== undefined) vehicle.year = input.year ?? null;
      if (input.color !== undefined) vehicle.color = input.color?.trim() || null;
      if (input.last_odometer_km !== undefined) vehicle.last_odometer_km = input.last_odometer_km ?? null;
      if (input.notes !== undefined) vehicle.notes = input.notes?.trim() || null;
      const customer = db.customers.find((c) => c.id === vehicle.customer_id);
      return { ...clone(vehicle), customer_name: customer?.name ?? null, customer_phone: customer?.phone ?? null };
    },

    async getTransactions(query: TransactionQuery = {}): Promise<TransactionListItem[]> {
      return listTransactionsMatching(query);
    },

    async getTransactionsPage(query: TransactionQuery & { page?: number; limit?: number } = {}) {
      return paginateRows(listTransactionsMatching(query), query);
    },

    async getTransaction(id: string): Promise<TransactionDetail> {
      const trx = db.transactions.find((t) => t.id === id);
      if (!trx) throw new ApiError("Transaksi tidak ditemukan.", "NOT_FOUND", 404);
      return buildTransactionDetail(trx);
    },

    async createTransaction(input: CreateTransactionInput, idempotencyKey: string): Promise<TransactionDetail> {
      const payloadHash = JSON.stringify(input);
      const existing = db.idempotency.get(idempotencyKey);
      if (existing) {
        if (existing.hash !== payloadHash) {
          throw new ApiError("Idempotency-Key sudah dipakai dengan payload berbeda.", "IDEMPOTENCY_CONFLICT", 409);
        }
        const trx = db.transactions.find((t) => t.id === existing.transactionId);
        if (trx) return buildTransactionDetail(trx);
      }
      if (!input.items.length) {
        throw new ApiError("Keranjang masih kosong.", "VALIDATION_ERROR", 400, [{ field: "items" }]);
      }
      const customer = input.customer_id ? db.customers.find((c) => c.id === input.customer_id && c.is_active) : null;
      if (input.customer_id && !customer) {
        throw new ApiError("Pelanggan tidak ditemukan.", "VALIDATION_ERROR", 400, [{ field: "customer_id" }]);
      }
      const vehicle = findVehicleForCustomer(input.vehicle_id ?? null, input.customer_id ?? null);

      const resolvedItems = input.items.map((line, index) => {
        const catalogItem = db.catalogItems.find((item) => item.id === line.catalog_item_id && item.is_active);
        if (!catalogItem) {
          throw new ApiError("Item katalog tidak ditemukan.", "VALIDATION_ERROR", 400, [{ field: `items[${index}].catalog_item_id` }]);
        }
        if (catalogItem.type === "part") {
          const available = catalogItem.stock_qty ?? 0;
          if (line.quantity > available) {
            throw new ApiError(`Stok ${catalogItem.name} tidak mencukupi.`, "INSUFFICIENT_STOCK", 409, [
              { field: `items[${index}].quantity`, item_id: catalogItem.id, item_name: catalogItem.name, requested: line.quantity, available },
            ]);
          }
        }
        return { catalogItem, quantity: line.quantity, notes: line.notes ?? null };
      });

      const subtotal = resolvedItems.reduce((sum, line) => sum + line.catalogItem.sell_price * line.quantity, 0);
      const discount = Math.max(0, Math.min(Math.floor(input.discount_amount ?? 0), subtotal));
      const taxAmount = roundTax(subtotal - discount, db.settings.tax_rate_percent);
      const total = subtotal - discount + taxAmount;
      const roundingAdjustment = calculateRoundingAdjustment(total, input.payment_method, {
        enabled: db.settings.cash_rounding_enabled ?? true,
        unit: db.settings.cash_rounding_unit ?? 100,
        mode: db.settings.cash_rounding_mode ?? "nearest",
      });
      const payable = payableAmount(total, roundingAdjustment);
      let paid = payable;
      if (input.payment_method === "cash") {
        const paidAmount = input.paid_amount ?? 0;
        if (paidAmount < payable) {
          throw new ApiError("Nominal uang diterima kurang dari total tagihan.", "INVALID_PAYMENT_AMOUNT", 422);
        }
        paid = paidAmount;
      }
      const change = input.payment_method === "cash" ? paid - payable : 0;
      const timestamp = now();
      const dateKey = wibDateKey(timestamp).replace(/-/g, "");
      const todayCount = db.transactions.filter((t) => wibDateKey(t.transacted_at) === wibDateKey(timestamp)).length;
      const sequence = Math.max(db.counters.transaction, todayCount + 14) + 1;
      db.counters.transaction = sequence;
      const invoiceNumber = `INV-${dateKey}-${String(sequence).padStart(3, "0")}`;

      const cashier = db.users.find((u) => u.role === "kasir") ?? db.users[0];
      const trx: MockTransaction = {
        id: `trx-${sequence}-${Math.random().toString(36).slice(2, 7)}`,
        invoice_number: invoiceNumber,
        customer_id: customer?.id ?? null,
        vehicle_id: vehicle?.id ?? null,
        odometer_km: input.odometer_km ?? null,
        subtotal,
        discount_amount: discount,
        tax_amount: taxAmount,
        total_amount: total,
        rounding_adjustment: roundingAdjustment,
        payment_method: input.payment_method,
        paid_amount: paid,
        change_amount: change,
        status: "completed",
        notes: input.notes?.trim() || null,
        void_reason: null,
        voided_at: null,
        voided_by: null,
        cashier_id: cashier?.id ?? "usr-kasir",
        transacted_at: timestamp.toISOString(),
        created_at: timestamp.toISOString(),
        updated_at: timestamp.toISOString(),
        items: resolvedItems.map((line, index) => ({
          id: `ti-new-${sequence}-${index}`,
          catalog_item_id: line.catalogItem.id,
          item_type: line.catalogItem.type,
          item_name: line.catalogItem.name,
          item_unit: line.catalogItem.unit,
          quantity: line.quantity,
          unit_price: line.catalogItem.sell_price,
          unit_cost: line.catalogItem.cost_price,
          line_total: line.catalogItem.sell_price * line.quantity,
          notes: line.notes,
        })),
      };
      db.transactions.push(trx);
      for (const line of resolvedItems) {
        if (line.catalogItem.type === "part" && line.catalogItem.stock_qty !== null) {
          line.catalogItem.stock_qty = Math.max(0, line.catalogItem.stock_qty - line.quantity);
        }
      }
      if (vehicle && input.odometer_km !== null && input.odometer_km !== undefined) {
        vehicle.last_odometer_km = input.odometer_km;
      }
      db.idempotency.set(idempotencyKey, { hash: payloadHash, transactionId: trx.id });
      return buildTransactionDetail(trx);
    },

    async voidTransaction(id: string, reason: string): Promise<VoidResult> {
      const trx = db.transactions.find((t) => t.id === id);
      if (!trx) throw new ApiError("Transaksi tidak ditemukan.", "NOT_FOUND", 404);
      if (trx.status === "voided") throw new ApiError("Transaksi sudah dibatalkan.", "ALREADY_VOIDED", 409);
      if (reason.trim().length < 3) {
        throw new ApiError("Alasan pembatalan minimal 3 karakter.", "VALIDATION_ERROR", 400, [{ field: "void_reason" }]);
      }
      trx.status = "voided";
      trx.void_reason = reason.trim();
      trx.voided_at = now().toISOString();
      trx.voided_by = db.users.find((u) => u.role === "kasir")?.id ?? null;
      trx.updated_at = trx.voided_at;
      let restocked = 0;
      for (const item of trx.items) {
        if (item.item_type === "part") {
          const catalogItem = db.catalogItems.find((c) => c.id === item.catalog_item_id);
          if (catalogItem && catalogItem.stock_qty !== null) {
            catalogItem.stock_qty += item.quantity;
            restocked += 1;
          }
        }
      }
      return {
        id: trx.id,
        invoice_number: trx.invoice_number,
        status: "voided",
        void_reason: trx.void_reason,
        voided_at: trx.voided_at,
        restocked_items_count: restocked,
      };
    },

    async getSettings(): Promise<WorkshopSettings> {
      return clone(db.settings);
    },

    async updateSettings(patch: Partial<WorkshopSettings>): Promise<WorkshopSettings> {
      if (patch.receipt_paper_size !== undefined) {
        if (patch.receipt_paper_size !== "58mm" && patch.receipt_paper_size !== "80mm") {
          throw new ApiError("Ukuran kertas struk harus 58mm atau 80mm.", "VALIDATION_ERROR", 400, [
            { field: "receipt_paper_size" },
          ]);
        }
        db.settings.receipt_paper_size = patch.receipt_paper_size;
      }
      const textFields: (keyof WorkshopSettings)[] = [
        "workshop_name",
        "workshop_address",
        "workshop_phone",
        "receipt_header",
        "receipt_footer",
      ];
      for (const field of textFields) {
        const value = patch[field];
        if (typeof value === "string") {
          if (field === "workshop_name" && !value.trim()) {
            throw new ApiError("Nama bengkel wajib diisi.", "VALIDATION_ERROR", 400, [{ field }]);
          }
          (db.settings[field] as string) = value.trim();
        }
      }
      return clone(db.settings);
    },
  };

  return adapter;
}

export type { PaymentMethod };
export { paymentMethodLabel };
