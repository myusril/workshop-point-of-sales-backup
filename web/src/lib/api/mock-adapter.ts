import type {
  AuditActorOption,
  AuditFilterOptions,
  AuditLogItem,
  AuditLogListParams,
  AuthUser,
  CatalogItem,
  CatalogItemInput,
  CatalogItemType,
  CatalogListParams,
  Category,
  CategoryType,
  ChangePasswordInput,
  ChangePasswordResult,
  Customer,
  CustomerDetail,
  CustomerInput,
  CustomerListParams,
  DashboardData,
  DeleteRoleResult,
  ListParams,
  LoginResult,
  Paginated,
  PaymentMethod,
  PermissionAction,
  PermissionEntry,
  PermissionMatrix,
  PermissionModuleKey,
  Role,
  RoleDto,
  RoleInput,
  RoleModulePermission,
  RolePermissionsResponse,
  RoleUpdateInput,
  SalesReport,
  SalesReportExport,
  Settings,
  StockInInput,
  StockInItem,
  StockInItemDetail,
  StockInListParams,
  StockInReceipt,
  Supplier,
  SupplierDeleteResult,
  SupplierInput,
  SupplierListParams,
  StockInReceiptDetail,
  TransactionDetail,
  TransactionItem,
  TransactionListParams,
  TransactionStatus,
  TransactionSummary,
  User,
  UserCreateInput,
  UserListParams,
  UserUpdateInput,
  Vehicle,
  VehicleHistory,
  VehicleInput,
  VehicleListParams,
} from "./types";
import { calculateRoundingAdjustment, payableAmount } from "../rounding";
import {
  createSeedDatabase,
  DEMO_TODAY,
  isLowStock,
  type AuditLogRecord,
  type CatalogItemRecord,
  type CustomerRecord,
  type Database,
  type RoleRecord,
  type StockInItemRecord,
  type StockInReceiptRecord,
  type SupplierRecord,
  type TransactionItemRecord,
  type TransactionRecord,
  type UserRecord,
  type VehicleRecord,
} from "./mock-db";
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  PERMISSION_MODULE_KEYS,
  emptyPermissionMatrix,
  fullPermissionMatrix,
  hasPermission,
  isPermissionSubset,
  permissionEntriesFromMatrix,
  permissionMatrixForRoleCode,
} from "../auth/permissions";
import { formatDate, formatPlate, normalizePlate, sleep, todayWib } from "../utils";
import { AUDIT_MODULES, auditActionLabel, auditModuleLabel } from "../audit";

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Array<Record<string, unknown>>;

  constructor(status: number, code: string, message: string, details?: Array<Record<string, unknown>>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const LATENCY = process.env.NODE_ENV === "test" ? 0 : 80;

let db: Database = createSeedDatabase();
let currentUser: UserRecord | null = null;
let idCounter = 1000;

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

async function wait() {
  if (LATENCY > 0) await sleep(LATENCY);
}

export function resetMockDb() {
  db = createSeedDatabase();
  currentUser = null;
  idCounter = 1000;
}

export function getMockUser(): UserRecord | null {
  return currentUser;
}

export function restoreMockUser(userId: string): boolean {
  const user = db.users.find((row) => row.id === userId && row.is_active);
  if (!user) return false;
  currentUser = user;
  return true;
}

function requireUser(): UserRecord {
  if (!currentUser) {
    throw new ApiError(401, "UNAUTHORIZED", "Sesi berakhir, silakan masuk kembali.");
  }
  const fresh = db.users.find((user) => user.id === currentUser?.id);
  if (!fresh || !fresh.is_active) {
    currentUser = null;
    throw new ApiError(401, "UNAUTHORIZED", "Sesi berakhir, silakan masuk kembali.");
  }
  return fresh;
}

function findRoleRecordById(id: string | null | undefined): RoleRecord | undefined {
  return id ? db.roles.find((role) => role.id === id) : undefined;
}

function findRoleRecordByCode(code: string): RoleRecord | undefined {
  const normalized = code.trim().toLowerCase();
  const aliased = normalized === "kasir" ? "cashier" : normalized;
  return db.roles.find((role) => role.code.toLowerCase() === aliased);
}

function roleRecordForUser(user: UserRecord): RoleRecord {
  const role = findRoleRecordById(user.role_id) ?? findRoleRecordByCode(user.role === "owner" ? "owner" : "cashier");
  if (!role) {
    throw new ApiError(500, "INTERNAL_ERROR", "Peran bawaan tidak ditemukan.");
  }
  return role;
}

function matrixForRole(role: RoleRecord): PermissionMatrix {
  if (role.code === "owner") return fullPermissionMatrix();
  const matrix = emptyPermissionMatrix();
  for (const row of db.rolePermissions.filter((item) => item.role_id === role.id)) {
    if (!PERMISSION_MODULE_KEYS.includes(row.module)) continue;
    matrix[row.module] = {
      view: row.view,
      create: row.create,
      update: row.update,
      delete: row.delete,
    };
  }
  return permissionMatrixForRoleCode(role.code, matrix);
}

function effectivePermissionsForUser(user: UserRecord): PermissionMatrix {
  return matrixForRole(roleRecordForUser(user));
}

function requirePermission(module: PermissionModuleKey, action: PermissionAction): UserRecord {
  const user = requireUser();
  if (!hasPermission(effectivePermissionsForUser(user), module, action)) {
    throw new ApiError(403, "FORBIDDEN", "Peran Anda tidak memiliki izin untuk aksi ini.");
  }
  return user;
}

function isActorOwner(user: UserRecord): boolean {
  return roleRecordForUser(user).code === "owner";
}

function toRoleDto(role: RoleRecord): RoleDto {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    is_builtin: role.is_builtin,
    users_count: db.users.filter((user) => user.role_id === role.id).length,
    created_at: role.created_at,
    updated_at: role.updated_at,
  };
}

function roleModulePermissions(role: RoleRecord): RoleModulePermission[] {
  const matrix = matrixForRole(role);
  return PERMISSION_MODULES.map(({ key, label }) => ({
    module: key,
    label,
    permissions: { ...matrix[key] },
    locked:
      role.code === "owner" ||
      (key === "access" && role.code !== "admin" && role.code !== "owner"),
  }));
}

function slugifyRoleName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  if (!base) return "role_custom";
  return /^[a-z]/.test(base) ? base : `role_${base}`;
}

function generateUniqueRoleCode(name: string): string {
  const base = slugifyRoleName(name);
  let candidate = base;
  let suffix = 2;
  while (db.roles.some((role) => role.code.toLowerCase() === candidate.toLowerCase())) {
    const suffixText = `_${suffix}`;
    candidate = `${base.slice(0, 60 - suffixText.length)}${suffixText}`;
    suffix += 1;
  }
  return candidate;
}

function publicUser(user: UserRecord): User {
  const role = roleRecordForUser(user);
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    role_id: role.id,
    role_code: role.code,
    role_name: role.name,
    is_active: user.is_active,
    last_login_at: user.last_login_at,
    notes: user.notes,
  };
}

function authUser(user: UserRecord): AuthUser {
  const role = roleRecordForUser(user);
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    role_id: role.id,
    role_code: role.code,
    role_name: role.name,
    permissions: permissionEntriesFromMatrix(matrixForRole(role)),
  };
}

function resolveRoleFromInput(
  input: { role?: string; role_id?: string },
  required: boolean,
): RoleRecord | null {
  let byId: RoleRecord | null = null;
  let byCode: RoleRecord | null = null;
  if (input.role_id) {
    byId = findRoleRecordById(input.role_id) ?? null;
    if (!byId) {
      throw new ApiError(400, "VALIDATION_ERROR", "Peran yang dipilih tidak ditemukan.", [{ field: "role_id" }]);
    }
  }
  if (input.role) {
    byCode = findRoleRecordByCode(input.role) ?? null;
    if (!byCode) {
      throw new ApiError(400, "VALIDATION_ERROR", "Peran yang dipilih tidak ditemukan.", [{ field: "role" }]);
    }
  }
  if (byId && byCode && byId.id !== byCode.id) {
    throw new ApiError(400, "VALIDATION_ERROR", "Peran yang dikirim tidak konsisten.", [{ field: "role_id" }]);
  }
  const resolved = byId ?? byCode;
  if (!resolved && required) {
    throw new ApiError(400, "VALIDATION_ERROR", "Peran wajib dipilih.", [{ field: "role" }]);
  }
  return resolved;
}

function assertActorCanAssignRole(actor: UserRecord, role: RoleRecord): void {
  if (isActorOwner(actor)) return;
  if (role.code === "owner") {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat memberikan peran Owner.");
  }
  const candidate = matrixForRole(role);
  const actorMatrix = effectivePermissionsForUser(actor);
  if (!isPermissionSubset(candidate, actorMatrix)) {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat memberikan peran dengan izin yang melebihi izin Anda.");
  }
}

function paginate<T>(rows: T[], params: ListParams = {}): Paginated<T> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  const total = rows.length;
  const total_pages = total === 0 ? 0 : Math.ceil(total / limit);
  const start = (page - 1) * limit;
  return {
    data: rows.slice(start, start + limit),
    meta: { page, limit, total, total_pages },
  };
}

function wibDateKey(iso: string): string {
  return todayWib(new Date(iso));
}

function userById(id: string | null): UserRecord | undefined {
  return id ? db.users.find((user) => user.id === id) : undefined;
}

function customerById(id: string | null): CustomerRecord | undefined {
  return id ? db.customers.find((customer) => customer.id === id) : undefined;
}

function vehicleById(id: string | null): VehicleRecord | undefined {
  return id ? db.vehicles.find((vehicle) => vehicle.id === id) : undefined;
}

function categoryById(id: string | null): Category | undefined {
  return id ? db.categories.find((category) => category.id === id) : undefined;
}

function supplierById(id: string | null): SupplierRecord | undefined {
  return id ? db.suppliers.find((supplier) => supplier.id === id) : undefined;
}

function supplierReceiptsCount(id: string): number {
  return db.stockInReceipts.filter((receipt) => receipt.supplier_id === id).length;
}

function toSupplier(supplier: SupplierRecord): Supplier {
  return {
    ...supplier,
    receipts_count: supplierReceiptsCount(supplier.id),
  };
}

function toVehicle(vehicle: VehicleRecord): Vehicle {
  const customer = customerById(vehicle.customer_id);
  return {
    ...vehicle,
    customer_name: customer?.name,
    customer_phone: customer?.phone ?? undefined,
  };
}

function catalogItemIsLowStock(item: CatalogItemRecord): boolean {
  return isLowStock(item);
}

function toCatalogItem(item: CatalogItemRecord, role: Role): CatalogItem {
  let cost = item.cost_price;
  if (role === "kasir") cost = null;
  const category = categoryById(item.category_id);
  return {
    id: item.id,
    category_id: item.category_id,
    category_name: category?.name ?? null,
    sku: item.sku,
    name: item.name,
    type: item.type,
    unit: item.unit,
    sell_price: item.sell_price,
    cost_price: cost,
    stock_qty: item.stock_qty,
    min_stock: item.min_stock,
    is_low_stock: catalogItemIsLowStock(item),
    is_active: item.is_active,
    description: item.description,
  };
}

function toCustomerSummary(customer: CustomerRecord): Customer {
  const customerVehicles = db.vehicles.filter((vehicle) => vehicle.customer_id === customer.id && vehicle.is_active);
  const completed = db.transactions
    .filter((trx) => trx.customer_id === customer.id && trx.status === "completed")
    .sort((a, b) => new Date(b.transacted_at).getTime() - new Date(a.transacted_at).getTime());
  const last = completed[0];
  const lastService = last
    ? last.items
        .filter((item) => item.item_type === "service")
        .map((item) => item.item_name)
        .join(" · ") || last.notes
    : null;
  return {
    ...customer,
    vehicles: customerVehicles.map((vehicle) => ({
      id: vehicle.id,
      plate_number: vehicle.plate_number,
      brand: vehicle.brand,
      model: vehicle.model,
    })),
    transaction_count: completed.length,
    last_transaction_at: last?.transacted_at ?? null,
    last_service: lastService,
    total_spent: completed.reduce((sum, trx) => sum + trx.total_amount, 0),
  };
}

function toCustomerDetail(customer: CustomerRecord): CustomerDetail {
  const summary = toCustomerSummary(customer);
  return {
    ...summary,
    vehicles: db.vehicles.filter((vehicle) => vehicle.customer_id === customer.id).map((vehicle) => ({ ...vehicle })),
  };
}

function toTransactionItem(item: TransactionItem, role: Role): TransactionItem {
  return { ...item, unit_cost: role === "kasir" ? null : item.unit_cost };
}

function transactionDetail(trx: TransactionRecord): TransactionDetail {
  const actor = requireUser();
  const actorRole: Role = roleRecordForUser(actor).code === "owner" ? "owner" : "kasir";
  const customer = customerById(trx.customer_id);
  const vehicle = vehicleById(trx.vehicle_id);
  const cashier = userById(trx.cashier_id);
  const voidedBy = userById(trx.voided_by);
  return {
    id: trx.id,
    invoice_number: trx.invoice_number,
    transacted_at: trx.transacted_at,
    customer_id: trx.customer_id,
    vehicle_id: trx.vehicle_id,
    odometer_km: trx.odometer_km,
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
    voided_by_name: voidedBy?.name ?? null,
    items: trx.items.map((item) => toTransactionItem(item, actorRole)),
    customer: customer ? { id: customer.id, name: customer.name, phone: customer.phone } : null,
    vehicle: vehicle
      ? {
          id: vehicle.id,
          plate_number: vehicle.plate_number,
          brand: vehicle.brand,
          model: vehicle.model,
          year: vehicle.year,
        }
      : null,
    cashier: cashier ? { id: cashier.id, name: cashier.name } : null,
    workshop: { ...db.settings },
  };
}

function toStockInItem(row: StockInItemRecord): StockInItem {
  const item = db.catalogItems.find((catalogItem) => catalogItem.id === row.catalog_item_id);
  return {
    id: row.id,
    catalog_item_id: row.catalog_item_id,
    item_name: item?.name ?? "Item dihapus",
    item_sku: item?.sku ?? null,
    item_unit: item?.unit ?? "pcs",
    quantity: row.quantity,
    unit_cost: row.unit_cost,
    line_total: row.line_total ?? (row.unit_cost !== null ? row.quantity * row.unit_cost : null),
  };
}

function toStockInItemDetail(row: StockInItemRecord): StockInItemDetail {
  return {
    ...toStockInItem(row),
    previous_stock_qty: row.previous_stock_qty,
    new_stock_qty: row.new_stock_qty,
    previous_cost_price: row.previous_cost_price,
    new_cost_price: row.new_cost_price,
  };
}

function stockInRows(receiptId: string): StockInItemRecord[] {
  return db.stockInItems.filter((item) => item.receipt_id === receiptId);
}

function toStockInReceipt(receipt: StockInReceiptRecord): StockInReceipt {
  const rows = stockInRows(receipt.id);
  const creator = userById(receipt.created_by);
  return {
    id: receipt.id,
    receipt_number: receipt.receipt_number,
    supplier_id: receipt.supplier_id,
    supplier_name: receipt.supplier_name,
    reference_no: receipt.reference_no,
    notes: receipt.notes,
    received_at: receipt.received_at,
    items_count: rows.length,
    total_quantity: rows.reduce((sum, item) => sum + item.quantity, 0),
    total_cost: receipt.total_cost,
    created_by: receipt.created_by,
    created_by_name: creator?.name ?? "Sistem",
    created_at: receipt.created_at,
    items: rows.map(toStockInItem),
  };
}

function toStockInReceiptDetail(receipt: StockInReceiptRecord): StockInReceiptDetail {
  const rows = stockInRows(receipt.id);
  const creator = userById(receipt.created_by);
  return {
    id: receipt.id,
    receipt_number: receipt.receipt_number,
    supplier_id: receipt.supplier_id,
    supplier_name: receipt.supplier_name,
    reference_no: receipt.reference_no,
    notes: receipt.notes,
    received_at: receipt.received_at,
    items_count: rows.length,
    total_quantity: rows.reduce((sum, item) => sum + item.quantity, 0),
    total_cost: receipt.total_cost,
    created_by: receipt.created_by,
    created_by_name: creator?.name ?? "Sistem",
    created_at: receipt.created_at,
    items: rows.map(toStockInItemDetail),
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
  const numerator = BigInt(previousStockQty) * BigInt(previousCostPrice) + BigInt(quantity) * BigInt(unitCost);
  const denominator = BigInt(previousStockQty) + BigInt(quantity);
  return Number((numerator * 2n + denominator) / (2n * denominator));
}

function nowIso(): string {
  return new Date().toISOString();
}

function hashPayload(payload: unknown): string {
  const text = JSON.stringify(payload);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return String(hash);
}

function validateVehicleAttributes(input: { year?: number | null; last_odometer_km?: number | null }, prefix = "") {
  const yearField = prefix ? `${prefix}.year` : "year";
  const odoField = prefix ? `${prefix}.last_odometer_km` : "last_odometer_km";
  if (input.year !== undefined && input.year !== null) {
    if (!Number.isInteger(input.year) || input.year < 1950 || input.year > 2100) {
      throw new ApiError(400, "VALIDATION_ERROR", "Tahun harus bilangan bulat 1950–2100.", [{ field: yearField }]);
    }
  }
  if (input.last_odometer_km !== undefined && input.last_odometer_km !== null) {
    if (!Number.isInteger(input.last_odometer_km) || input.last_odometer_km < 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "KM terakhir harus bilangan bulat ≥ 0.", [{ field: odoField }]);
    }
  }
}

function nowWibIso(): string {
  const now = new Date();
  return `${todayWib(now)}T${new Date(now.getTime() + 7 * 3600 * 1000).toISOString().slice(11, 16)}:00+07:00`;
}

function estimateGrossProfit(rows: TransactionRecord[]): number {
  let netRevenue = 0;
  let cogs = 0;
  for (const trx of rows) {
    const costedLineTotal = trx.items
      .filter((item) => item.unit_cost !== null)
      .reduce((sum, item) => sum + item.line_total, 0);
    if (trx.subtotal > 0) {
      netRevenue += Math.round(((trx.subtotal - trx.discount_amount) * costedLineTotal) / trx.subtotal);
    }
    cogs += trx.items
      .filter((item) => item.unit_cost !== null)
      .reduce((sum, item) => sum + (item.unit_cost ?? 0) * item.quantity, 0);
  }
  return netRevenue - cogs;
}

function computeSalesReport(from: string, to: string): SalesReport {
  const inRange = (trx: TransactionRecord) => {
    const key = wibDateKey(trx.transacted_at);
    return key >= from && key <= to;
  };
  const completed = db.transactions.filter((trx) => trx.status === "completed" && inRange(trx));
  const voided = db.transactions.filter((trx) => trx.status === "voided" && inRange(trx));

  const total_subtotal = completed.reduce((sum, trx) => sum + trx.subtotal, 0);
  const total_discount = completed.reduce((sum, trx) => sum + trx.discount_amount, 0);
  const total_tax = completed.reduce((sum, trx) => sum + trx.tax_amount, 0);
  const total_revenue = total_subtotal - total_discount + total_tax;
  const total_recorded_cogs = completed.reduce(
    (sum, trx) =>
      sum + trx.items.reduce((itemSum, item) => itemSum + (item.unit_cost ?? 0) * item.quantity, 0),
    0,
  );
  const total_rounding_adjustment = completed.reduce(
    (sum, trx) => sum + (trx.rounding_adjustment ?? 0),
    0,
  );
  const total_service_revenue = completed.reduce(
    (sum, trx) =>
      sum + trx.items.filter((item) => item.item_type === "service").reduce((itemSum, item) => itemSum + item.line_total, 0),
    0,
  );
  const total_part_revenue = completed.reduce(
    (sum, trx) =>
      sum + trx.items.filter((item) => item.item_type === "part").reduce((itemSum, item) => itemSum + item.line_total, 0),
    0,
  );
  const items_without_cost_count = completed.reduce(
    (sum, trx) => sum + trx.items.filter((item) => item.unit_cost === null).length,
    0,
  );
  const average_ticket = completed.length > 0 ? Math.floor(total_revenue / completed.length) : 0;

  const methods: PaymentMethod[] = ["cash", "qris", "transfer", "card"];
  const by_payment_method = methods.map((method) => {
    const rows = completed.filter((trx) => trx.payment_method === method);
    return {
      method,
      transactions: rows.length,
      total_amount: rows.reduce((sum, trx) => sum + trx.total_amount, 0),
      rounding_adjustment: rows.reduce((sum, trx) => sum + (trx.rounding_adjustment ?? 0), 0),
    };
  });

  const dailyMap = new Map<string, { transactions: number; revenue: number }>();
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor <= end) {
    dailyMap.set(cursor.toISOString().slice(0, 10), { transactions: 0, revenue: 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  for (const trx of completed) {
    const key = wibDateKey(trx.transacted_at);
    const bucket = dailyMap.get(key) ?? { transactions: 0, revenue: 0 };
    bucket.transactions += 1;
    bucket.revenue += trx.total_amount;
    dailyMap.set(key, bucket);
  }
  const daily_trend = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, ...value }));

  function topItems(type: "service" | "part") {
    const map = new Map<string, { catalog_item_id: string; name: string; quantity_sold: number; revenue: number }>();
    for (const trx of completed) {
      for (const item of trx.items) {
        if (item.item_type !== type) continue;
        const existing = map.get(item.catalog_item_id) ?? {
          catalog_item_id: item.catalog_item_id,
          name: item.item_name,
          quantity_sold: 0,
          revenue: 0,
        };
        existing.quantity_sold += item.quantity;
        existing.revenue += item.line_total;
        map.set(item.catalog_item_id, existing);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.quantity_sold - a.quantity_sold || b.revenue - a.revenue)
      .slice(0, 5);
  }

  return {
    period: { from, to, timezone: "Asia/Jakarta" },
    summary: {
      total_subtotal,
      total_discount,
      total_tax,
      total_revenue,
      completed_transactions: completed.length,
      voided_transactions: voided.length,
      average_ticket,
      total_recorded_cogs,
      estimated_gross_profit: estimateGrossProfit(completed),
      items_without_cost_count,
      total_rounding_adjustment,
    },
    by_payment_method,
    daily_trend,
    top_services: topItems("service"),
    top_parts: topItems("part"),
    total_service_revenue,
    total_part_revenue,
  };
}

const AUDIT_MODULE_ENTITY_TYPES: Record<string, string[]> = {
  users: ["user"],
  roles: ["role"],
  settings: ["settings"],
  customers: ["customer"],
  vehicles: ["vehicle"],
  catalog: ["catalog_item", "service_category"],
  suppliers: ["supplier"],
  stock_in: ["stock_in_receipt"],
  transactions: ["transaction"],
};

const AUDIT_SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|hash|token|secret|authorization|api[_-]?key|credential|private[_-]?key)/i;

function sanitizeMockAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => sanitizeMockAuditValue(item));
  if (typeof value === "object" && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      if (AUDIT_SENSITIVE_KEY_PATTERN.test(key)) continue;
      if (key === "changed_fields" && Array.isArray(raw)) {
        result[key] = raw.filter(
          (item) => typeof item !== "string" || !AUDIT_SENSITIVE_KEY_PATTERN.test(item),
        );
        continue;
      }
      result[key] = sanitizeMockAuditValue(raw);
    }
    return result;
  }
  if (typeof value === "string" && /^\$2[aby]\$\d{2}\$|^\$argon2/i.test(value)) {
    return "[DISANITASI]";
  }
  return value;
}

function auditBoundary(value: string | undefined, edge: "from" | "to"): number | undefined {
  if (!value) return undefined;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = dateOnly ? new Date(`${value}T00:00:00+07:00`) : new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  if (edge === "to") {
    return dateOnly ? parsed.getTime() + 24 * 60 * 60 * 1000 : parsed.getTime() + 1;
  }
  return parsed.getTime();
}

function toAuditLogItem(row: AuditLogRecord): AuditLogItem {
  return {
    ...row,
    metadata: sanitizeMockAuditValue(row.metadata) as Record<string, unknown>,
  };
}

export const mockAdapter = {
  async login(username: string, password: string): Promise<LoginResult> {
    await wait();
    const user = db.users.find((row) => row.username.toLowerCase() === username.trim().toLowerCase());
    if (!user || user.password !== password) {
      throw new ApiError(401, "UNAUTHORIZED", "Username atau kata sandi salah.");
    }
    if (!user.is_active) {
      throw new ApiError(401, "UNAUTHORIZED", "Akun nonaktif. Hubungi Owner/Admin bengkel.");
    }
    user.last_login_at = nowIso();
    currentUser = user;
    return {
      access_token: `mock-access-${user.id}-${Date.now()}`,
      refresh_token: `mock-refresh-${user.id}`,
      expires_in: 900,
      user: authUser(user),
    };
  },

  async refresh(): Promise<LoginResult> {
    await wait();
    const user = requireUser();
    return {
      access_token: `mock-access-${user.id}-${Date.now()}`,
      refresh_token: `mock-refresh-${user.id}`,
      expires_in: 900,
      user: authUser(user),
    };
  },

  async logout(): Promise<{ logged_out: boolean }> {
    await wait();
    currentUser = null;
    return { logged_out: true };
  },

  async changePassword(input: ChangePasswordInput): Promise<ChangePasswordResult> {
    await wait();
    const user = requireUser();
    if (!input.current_password) {
      throw new ApiError(400, "VALIDATION_ERROR", "Kata sandi saat ini wajib diisi.", [
        { field: "current_password" },
      ]);
    }
    if (user.password !== input.current_password) {
      throw new ApiError(400, "VALIDATION_ERROR", "Kata sandi saat ini tidak sesuai.", [
        { field: "current_password" },
      ]);
    }
    if (!input.new_password || input.new_password.length < 8) {
      throw new ApiError(400, "VALIDATION_ERROR", "Kata sandi baru minimal 8 karakter.", [
        { field: "new_password" },
      ]);
    }
    if (input.confirm_password !== undefined && input.confirm_password !== input.new_password) {
      throw new ApiError(400, "VALIDATION_ERROR", "Konfirmasi kata sandi baru tidak sesuai.", [
        { field: "confirm_password" },
      ]);
    }
    if (input.new_password === input.current_password) {
      throw new ApiError(400, "VALIDATION_ERROR", "Kata sandi baru harus berbeda dari kata sandi saat ini.", [
        { field: "new_password" },
      ]);
    }
    user.password = input.new_password;
    currentUser = null;
    return { changed: true };
  },

  async me(): Promise<AuthUser & { is_active: boolean }> {
    await wait();
    const user = requireUser();
    return { ...authUser(user), is_active: user.is_active };
  },

  async listUsers(params: UserListParams = {}): Promise<Paginated<User>> {
    await wait();
    requirePermission("users", "view");
    let rows = [...db.users];
    if (params.role_id) rows = rows.filter((user) => user.role_id === params.role_id);
    else if (params.role) {
      const role = findRoleRecordByCode(params.role);
      rows = role ? rows.filter((user) => user.role_id === role.id) : [];
    }
    if (params.is_active !== undefined) rows = rows.filter((user) => user.is_active === params.is_active);
    if (params.q) {
      const q = params.q.toLowerCase();
      rows = rows.filter((user) => user.name.toLowerCase().includes(q) || user.username.toLowerCase().includes(q));
    }
    return paginate(rows.map(publicUser), params);
  },

  async createUser(input: UserCreateInput): Promise<User> {
    await wait();
    const actor = requirePermission("users", "create");
    const role = resolveRoleFromInput(input, true);
    if (!role) throw new ApiError(400, "VALIDATION_ERROR", "Peran wajib dipilih.", [{ field: "role" }]);
    assertActorCanAssignRole(actor, role);
    if (!input.name.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Nama wajib diisi.", [{ field: "name" }]);
    const username = input.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,}$/.test(username)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Username minimal 3 karakter (huruf, angka, titik, garis).", [{ field: "username" }]);
    }
    if (input.password.length < 8) {
      throw new ApiError(400, "VALIDATION_ERROR", "Kata sandi minimal 8 karakter.", [{ field: "password" }]);
    }
    if (db.users.some((user) => user.username.toLowerCase() === username)) {
      throw new ApiError(409, "DUPLICATE_USERNAME", "Username sudah dipakai akun lain.");
    }
    const user: UserRecord = {
      id: nextId("usr"),
      name: input.name.trim(),
      username,
      password: input.password,
      role: role.code === "owner" ? "owner" : "kasir",
      role_id: role.id,
      is_active: true,
      last_login_at: null,
      notes: input.notes ?? null,
    };
    db.users.push(user);
    return publicUser(user);
  },

  async updateUser(id: string, patch: UserUpdateInput): Promise<User> {
    await wait();
    const actor = requirePermission("users", "update");
    const user = db.users.find((row) => row.id === id);
    if (!user) throw new ApiError(404, "NOT_FOUND", "Akun tidak ditemukan.");
    const targetRole = roleRecordForUser(user);
    const newRole = resolveRoleFromInput(patch, false);
    if (user.id === actor.id) {
      if (patch.is_active === false) {
        throw new ApiError(400, "VALIDATION_ERROR", "Akun sendiri tidak dapat dinonaktifkan.", [{ field: "is_active" }]);
      }
      if (newRole && newRole.id !== targetRole.id) {
        throw new ApiError(400, "VALIDATION_ERROR", "Peran akun sendiri tidak dapat diturunkan.", [{ field: "role" }]);
      }
    }
    if (!isActorOwner(actor)) {
      if (targetRole.code === "owner") {
        throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat mengubah akun Owner.");
      }
      const targetMatrix = matrixForRole(targetRole);
      if (!isPermissionSubset(targetMatrix, effectivePermissionsForUser(actor))) {
        throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat mengubah akun dengan izin yang melebihi izin Anda.");
      }
      if (newRole) assertActorCanAssignRole(actor, newRole);
    }
    const nextIsActive = patch.is_active !== undefined ? patch.is_active : user.is_active;
    const roleChangingAway = newRole !== null && newRole.id !== targetRole.id;
    if (targetRole.code === "owner" && user.is_active && (!nextIsActive || roleChangingAway)) {
      const otherOwners = db.users.filter(
        (row) => row.id !== user.id && row.is_active && roleRecordForUser(row).id === targetRole.id,
      ).length;
      if (otherOwners === 0) {
        throw new ApiError(400, "VALIDATION_ERROR", "Owner aktif terakhir tidak dapat dinonaktifkan atau diubah perannya.", [
          { field: nextIsActive ? "role" : "is_active" },
        ]);
      }
    }
    if (patch.name !== undefined) {
      if (!patch.name.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Nama wajib diisi.", [{ field: "name" }]);
      user.name = patch.name.trim();
    }
    if (newRole) {
      user.role = newRole.code === "owner" ? "owner" : "kasir";
      user.role_id = newRole.id;
    }
    if (patch.is_active !== undefined) user.is_active = patch.is_active;
    if (patch.notes !== undefined) user.notes = patch.notes;
    if (patch.password !== undefined) {
      if (patch.password.length < 8) {
        throw new ApiError(400, "VALIDATION_ERROR", "Kata sandi minimal 8 karakter.", [{ field: "password" }]);
      }
      user.password = patch.password;
    }
    return publicUser(user);
  },

  async listRoles(): Promise<RoleDto[]> {
    await wait();
    const actor = requireUser();
    const allowed =
      hasPermission(effectivePermissionsForUser(actor), "access", "view") ||
      hasPermission(effectivePermissionsForUser(actor), "users", "view");
    if (!allowed) {
      throw new ApiError(403, "FORBIDDEN", "Peran Anda tidak memiliki izin untuk aksi ini.");
    }
    return [...db.roles]
      .sort((a, b) => {
        if (a.is_builtin !== b.is_builtin) return a.is_builtin ? -1 : 1;
        return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
      })
      .map(toRoleDto);
  },

  async createRole(input: RoleInput): Promise<RoleDto> {
    await wait();
    requirePermission("access", "create");
    const name = input.name.trim();
    if (!name) throw new ApiError(400, "VALIDATION_ERROR", "Nama peran wajib diisi.", [{ field: "name" }]);
    if (name.length > 120) {
      throw new ApiError(400, "VALIDATION_ERROR", "Nama peran maksimal 120 karakter.", [{ field: "name" }]);
    }
    const description = input.description?.trim() || null;
    if (description && description.length > 500) {
      throw new ApiError(400, "VALIDATION_ERROR", "Deskripsi peran maksimal 500 karakter.", [{ field: "description" }]);
    }
    if (db.roles.some((role) => role.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new ApiError(409, "DUPLICATE_ROLE", "Nama peran sudah terdaftar.", [{ field: "name" }]);
    }
    const now = nowIso();
    const role: RoleRecord = {
      id: nextId("role"),
      code: generateUniqueRoleCode(name),
      name,
      description,
      is_builtin: false,
      created_at: now,
      updated_at: now,
    };
    db.roles.push(role);
    for (const moduleKey of PERMISSION_MODULE_KEYS) {
      db.rolePermissions.push({
        role_id: role.id,
        module: moduleKey,
        view: false,
        create: false,
        update: false,
        delete: false,
      });
    }
    return toRoleDto(role);
  },

  async updateRole(id: string, input: RoleUpdateInput): Promise<RoleDto> {
    await wait();
    const actor = requirePermission("access", "update");
    const role = findRoleRecordById(id);
    if (!role) throw new ApiError(404, "NOT_FOUND", "Peran tidak ditemukan.");
    if (role.code === "owner" && !isActorOwner(actor)) {
      throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat mengubah peran Owner.");
    }
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new ApiError(400, "VALIDATION_ERROR", "Nama peran wajib diisi.", [{ field: "name" }]);
      if (name.length > 120) {
        throw new ApiError(400, "VALIDATION_ERROR", "Nama peran maksimal 120 karakter.", [{ field: "name" }]);
      }
      if (db.roles.some((row) => row.id !== id && row.name.trim().toLowerCase() === name.toLowerCase())) {
        throw new ApiError(409, "DUPLICATE_ROLE", "Nama peran sudah terdaftar.", [{ field: "name" }]);
      }
      role.name = name;
    }
    if (input.description !== undefined) {
      const description = input.description?.trim() || null;
      if (description && description.length > 500) {
        throw new ApiError(400, "VALIDATION_ERROR", "Deskripsi peran maksimal 500 karakter.", [{ field: "description" }]);
      }
      role.description = description;
    }
    role.updated_at = nowIso();
    return toRoleDto(role);
  },

  async deleteRole(id: string): Promise<DeleteRoleResult> {
    await wait();
    const actor = requirePermission("access", "delete");
    const role = findRoleRecordById(id);
    if (!role) throw new ApiError(404, "NOT_FOUND", "Peran tidak ditemukan.");
    if (role.is_builtin) {
      throw new ApiError(403, "FORBIDDEN", "Peran bawaan tidak dapat dihapus.");
    }
    if (role.code === "owner" && !isActorOwner(actor)) {
      throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat menghapus peran Owner.");
    }
    if (db.users.some((user) => user.role_id === role.id)) {
      throw new ApiError(409, "ROLE_IN_USE", "Peran masih digunakan oleh akun pengguna.");
    }
    db.roles = db.roles.filter((row) => row.id !== role.id);
    db.rolePermissions = db.rolePermissions.filter((row) => row.role_id !== role.id);
    return { id, action: "deleted" };
  },

  async getRolePermissions(id: string): Promise<RolePermissionsResponse> {
    await wait();
    requirePermission("access", "view");
    const role = findRoleRecordById(id);
    if (!role) throw new ApiError(404, "NOT_FOUND", "Peran tidak ditemukan.");
    return { role: toRoleDto(role), modules: roleModulePermissions(role) };
  },

  async updateRolePermissions(
    id: string,
    input: { permissions: PermissionEntry[] },
  ): Promise<RolePermissionsResponse> {
    await wait();
    const actor = requirePermission("access", "update");
    const role = findRoleRecordById(id);
    if (!role) throw new ApiError(404, "NOT_FOUND", "Peran tidak ditemukan.");
    if (role.code === "owner") {
      throw new ApiError(403, "FORBIDDEN", "Hak akses peran Owner tidak dapat diubah.");
    }
    if (!isActorOwner(actor) && role.id === roleRecordForUser(actor).id) {
      throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat mengubah hak akses peran Anda sendiri.");
    }
    if (!Array.isArray(input.permissions) || input.permissions.length === 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "Daftar hak akses wajib diisi.", [{ field: "permissions" }]);
    }
    const seen = new Set<string>();
    const entries: PermissionEntry[] = [];
    for (const [index, item] of input.permissions.entries()) {
      if (!PERMISSION_MODULE_KEYS.includes(item.module)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Modul hak akses tidak dikenal.", [
          { field: `permissions[${index}].module`, message: "Modul hak akses tidak dikenal." },
        ]);
      }
      if (seen.has(item.module)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Modul hak akses tidak boleh duplikat.", [
          { field: `permissions[${index}].module`, message: "Modul hak akses duplikat." },
        ]);
      }
      seen.add(item.module);
      entries.push({
        module: item.module,
        view: item.view,
        create: item.create,
        update: item.update,
        delete: item.delete,
      });
    }
    if (role.code !== "admin" && entries.some((entry) => entry.module === "access" && (entry.view || entry.create || entry.update || entry.delete))) {
      throw new ApiError(400, "VALIDATION_ERROR", "Modul Hak Akses hanya dapat diberikan kepada peran Admin.", [
        { field: "permissions.access", message: "Modul Hak Akses hanya dapat diberikan kepada peran Admin." },
      ]);
    }
    if (!isActorOwner(actor)) {
      const actorMatrix = effectivePermissionsForUser(actor);
      for (const entry of entries) {
        for (const action of PERMISSION_ACTIONS) {
          if (entry[action] && !hasPermission(actorMatrix, entry.module, action)) {
            throw new ApiError(403, "FORBIDDEN", "Anda tidak dapat memberikan izin yang tidak Anda miliki.", [
              { field: `permissions.${entry.module}.${action}`, message: "Izin melebihi hak akses Anda." },
            ]);
          }
        }
      }
    }
    for (const entry of entries) {
      const existing = db.rolePermissions.find((row) => row.role_id === role.id && row.module === entry.module);
      const nextRow = {
        role_id: role.id,
        module: entry.module,
        view: role.code !== "admin" && entry.module === "access" ? false : entry.view,
        create: role.code !== "admin" && entry.module === "access" ? false : entry.create,
        update: role.code !== "admin" && entry.module === "access" ? false : entry.update,
        delete: role.code !== "admin" && entry.module === "access" ? false : entry.delete,
      };
      if (existing) Object.assign(existing, nextRow);
      else db.rolePermissions.push(nextRow);
    }
    role.updated_at = nowIso();
    return { role: toRoleDto(role), modules: roleModulePermissions(role) };
  },

  async listCategories(params: { type?: CategoryType | "all"; is_active?: boolean } = {}): Promise<Category[]> {
    await wait();
    requirePermission("catalog", "view");
    let rows = [...db.categories];
    if (params.type && params.type !== "all") {
      rows = rows.filter((category) => category.type === params.type || category.type === "both");
    }
    if (params.is_active !== undefined) rows = rows.filter((category) => category.is_active === params.is_active);
    return rows.sort((a, b) => a.sort_order - b.sort_order);
  },

  async createCategory(input: { name: string; type: CategoryType; sort_order?: number }): Promise<Category> {
    await wait();
    requirePermission("catalog", "create");
    const name = input.name.trim();
    if (!name) throw new ApiError(400, "VALIDATION_ERROR", "Nama kategori wajib diisi.", [{ field: "name" }]);
    if (db.categories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
      throw new ApiError(409, "DUPLICATE_CATEGORY", "Nama kategori sudah terdaftar.");
    }
    const category: Category = {
      id: nextId("cat"),
      name,
      type: input.type,
      sort_order: input.sort_order ?? db.categories.length + 1,
      is_active: true,
    };
    db.categories.push(category);
    return category;
  },

  async updateCategory(id: string, patch: Partial<{ name: string; type: CategoryType; sort_order: number; is_active: boolean }>): Promise<Category> {
    await wait();
    requirePermission("catalog", "update");
    const category = db.categories.find((row) => row.id === id);
    if (!category) throw new ApiError(404, "NOT_FOUND", "Kategori tidak ditemukan.");
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) throw new ApiError(400, "VALIDATION_ERROR", "Nama kategori wajib diisi.", [{ field: "name" }]);
      if (db.categories.some((row) => row.id !== id && row.name.toLowerCase() === name.toLowerCase())) {
        throw new ApiError(409, "DUPLICATE_CATEGORY", "Nama kategori sudah terdaftar.");
      }
      category.name = name;
    }
    if (patch.type !== undefined) category.type = patch.type;
    if (patch.sort_order !== undefined) category.sort_order = patch.sort_order;
    if (patch.is_active !== undefined) category.is_active = patch.is_active;
    return { ...category };
  },

  async listCatalogItems(params: CatalogListParams = {}): Promise<Paginated<CatalogItem>> {
    await wait();
    const actor = requirePermission("catalog", "view");
    const role = roleRecordForUser(actor).code === "owner" ? "owner" : "kasir";
    let rows = [...db.catalogItems];
    if (role === "kasir") {
      rows = rows.filter((item) => item.is_active);
    } else if (params.is_active !== undefined) {
      rows = rows.filter((item) => item.is_active === params.is_active);
    }
    if (params.type && params.type !== "all") rows = rows.filter((item) => item.type === params.type);
    if (params.category_id) rows = rows.filter((item) => item.category_id === params.category_id);
    if (params.low_stock) rows = rows.filter((item) => catalogItemIsLowStock(item));
    if (params.q) {
      const q = params.q.toLowerCase();
      rows = rows.filter(
        (item) =>
          item.name.toLowerCase().includes(q) || (item.sku ?? "").toLowerCase().includes(q),
      );
    }
    return paginate(rows.map((item) => toCatalogItem(item, role)), params);
  },

  async getCatalogItem(id: string): Promise<CatalogItem> {
    await wait();
    const actor = requirePermission("catalog", "view");
    const role: Role = roleRecordForUser(actor).code === "owner" ? "owner" : "kasir";
    const item = db.catalogItems.find((row) => row.id === id);
    if (!item || (role === "kasir" && !item.is_active)) {
      throw new ApiError(404, "NOT_FOUND", "Item katalog tidak ditemukan.");
    }
    return toCatalogItem(item, role);
  },

  async createCatalogItem(input: CatalogItemInput): Promise<CatalogItem> {
    await wait();
    const actor = requirePermission("catalog", "create");
    if (!input.name.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Nama item wajib diisi.", [{ field: "name" }]);
    if (input.sell_price < 0 || !Number.isInteger(input.sell_price)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Harga jual harus bilangan bulat ≥ 0.", [{ field: "sell_price" }]);
    }
    const isService = input.type === "service";
    if (!isService) {
      if (input.cost_price !== undefined && input.cost_price !== null) {
        throw new ApiError(400, "VALIDATION_ERROR", "Harga modal sparepart dihitung otomatis dari Stok Masuk.", [{ field: "cost_price" }]);
      }
      if (input.stock_qty !== undefined && input.stock_qty !== 0) {
        throw new ApiError(400, "VALIDATION_ERROR", "Stok awal sparepart hanya dapat dicatat melalui Stok Masuk.", [{ field: "stock_qty" }]);
      }
    } else if (input.cost_price !== undefined && input.cost_price !== null && (input.cost_price < 0 || !Number.isInteger(input.cost_price))) {
      throw new ApiError(400, "VALIDATION_ERROR", "Harga modal harus bilangan bulat ≥ 0.", [{ field: "cost_price" }]);
    }
    if (input.category_id && !categoryById(input.category_id)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Kategori tidak ditemukan.", [{ field: "category_id" }]);
    }
    const sku = input.sku?.trim() || null;
    if (sku && db.catalogItems.some((item) => item.sku?.toLowerCase() === sku.toLowerCase())) {
      throw new ApiError(409, "DUPLICATE_SKU", "SKU sudah dipakai item lain.");
    }
    const minStock = isService ? null : input.min_stock ?? null;
    if (minStock !== null && (minStock < 0 || !Number.isInteger(minStock))) {
      throw new ApiError(400, "VALIDATION_ERROR", "Batas stok menipis harus bilangan bulat ≥ 0.", [{ field: "min_stock" }]);
    }
    const item: CatalogItemRecord = {
      id: nextId(input.type === "service" ? "svc" : "part"),
      category_id: input.category_id ?? null,
      sku,
      name: input.name.trim(),
      type: input.type,
      unit: input.unit?.trim() || (isService ? "jasa" : "pcs"),
      sell_price: input.sell_price,
      cost_price: isService ? input.cost_price ?? null : null,
      stock_qty: isService ? null : 0,
      min_stock: minStock,
      description: input.description ?? null,
      is_active: input.is_active ?? true,
    };
    db.catalogItems.push(item);
    return toCatalogItem(item, actor.role);
  },

  async updateCatalogItem(
    id: string,
    patch: Partial<{
      category_id: string | null;
      sku: string | null;
      name: string;
      type: CatalogItemType;
      unit: string;
      sell_price: number;
      cost_price: number | null;
      stock_qty: number | null;
      min_stock: number | null;
      description: string | null;
      is_active: boolean;
    }>,
  ): Promise<CatalogItem> {
    await wait();
    const actor = requirePermission("catalog", "update");
    const item = db.catalogItems.find((row) => row.id === id);
    if (!item) throw new ApiError(404, "NOT_FOUND", "Item katalog tidak ditemukan.");
    if (patch.type !== undefined) {
      throw new ApiError(400, "VALIDATION_ERROR", "Tipe item katalog tidak dapat diubah.", [{ field: "type" }]);
    }
    if (patch.stock_qty !== undefined) {
      throw new ApiError(400, "VALIDATION_ERROR", "Stok sparepart hanya dapat diubah melalui Stok Masuk.", [{ field: "stock_qty" }]);
    }
    if (item.type === "part" && patch.cost_price !== undefined) {
      throw new ApiError(400, "VALIDATION_ERROR", "Harga modal sparepart dihitung otomatis dari Stok Masuk.", [{ field: "cost_price" }]);
    }
    if (patch.category_id !== undefined) {
      if (patch.category_id && !categoryById(patch.category_id)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Kategori tidak ditemukan.", [{ field: "category_id" }]);
      }
      item.category_id = patch.category_id;
    }
    if (patch.sku !== undefined) {
      const sku = patch.sku?.trim() || null;
      if (sku && db.catalogItems.some((row) => row.id !== id && row.sku?.toLowerCase() === sku.toLowerCase())) {
        throw new ApiError(409, "DUPLICATE_SKU", "SKU sudah dipakai item lain.");
      }
      item.sku = sku;
    }
    if (patch.name !== undefined) {
      if (!patch.name.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Nama item wajib diisi.", [{ field: "name" }]);
      item.name = patch.name.trim();
    }
    if (patch.unit !== undefined) item.unit = patch.unit.trim() || item.unit;
    if (patch.sell_price !== undefined) {
      if (patch.sell_price < 0 || !Number.isInteger(patch.sell_price)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Harga jual harus bilangan bulat ≥ 0.", [{ field: "sell_price" }]);
      }
      item.sell_price = patch.sell_price;
    }
    if (patch.cost_price !== undefined && item.type === "service") {
      if (patch.cost_price !== null && (patch.cost_price < 0 || !Number.isInteger(patch.cost_price))) {
        throw new ApiError(400, "VALIDATION_ERROR", "Harga modal harus bilangan bulat ≥ 0.", [{ field: "cost_price" }]);
      }
      item.cost_price = patch.cost_price;
    }
    if (patch.min_stock !== undefined) {
      if (item.type === "service") {
        item.min_stock = null;
      } else {
        if (patch.min_stock !== null && (patch.min_stock < 0 || !Number.isInteger(patch.min_stock))) {
          throw new ApiError(400, "VALIDATION_ERROR", "Batas stok menipis harus bilangan bulat ≥ 0.", [{ field: "min_stock" }]);
        }
        item.min_stock = patch.min_stock;
      }
    }
    if (patch.description !== undefined) item.description = patch.description;
    if (patch.is_active !== undefined) item.is_active = patch.is_active;
    return toCatalogItem(item, actor.role);
  },

  async updateCatalogItemStatus(id: string, is_active: boolean): Promise<{ id: string; is_active: boolean }> {
    await wait();
    requirePermission("catalog", "update");
    const item = db.catalogItems.find((row) => row.id === id);
    if (!item) throw new ApiError(404, "NOT_FOUND", "Item katalog tidak ditemukan.");
    item.is_active = is_active;
    return { id: item.id, is_active: item.is_active };
  },

  async listSuppliers(params: SupplierListParams = {}): Promise<Paginated<Supplier>> {
    await wait();
    requirePermission("suppliers", "view");
    let rows = [...db.suppliers];
    if (params.active !== undefined) rows = rows.filter((supplier) => supplier.is_active === params.active);
    if (params.search) {
      const q = params.search.trim().toLowerCase();
      if (q) {
        rows = rows.filter(
          (supplier) =>
            supplier.name.toLowerCase().includes(q) ||
            (supplier.phone ?? "").toLowerCase().includes(q) ||
            (supplier.address ?? "").toLowerCase().includes(q),
        );
      }
    }
    rows.sort((a, b) => a.name.localeCompare(b.name, "id"));
    return paginate(rows.map(toSupplier), params);
  },

  async createSupplier(input: SupplierInput): Promise<Supplier> {
    await wait();
    requirePermission("suppliers", "create");
    const name = input.name.trim();
    if (!name) throw new ApiError(400, "VALIDATION_ERROR", "Nama supplier wajib diisi.", [{ field: "name" }]);
    if (name.length > 120) {
      throw new ApiError(400, "VALIDATION_ERROR", "Nama supplier maksimal 120 karakter.", [{ field: "name" }]);
    }
    const phone = input.phone?.trim() || null;
    if (phone && phone.length > 30) {
      throw new ApiError(400, "VALIDATION_ERROR", "No. HP maksimal 30 karakter.", [{ field: "phone" }]);
    }
    if (db.suppliers.some((supplier) => supplier.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new ApiError(409, "DUPLICATE_SUPPLIER", "Nama supplier sudah terdaftar.", [{ field: "name" }]);
    }
    const now = nowIso();
    const supplier: SupplierRecord = {
      id: nextId("sup"),
      name,
      phone,
      address: input.address?.trim() || null,
      notes: input.notes?.trim() || null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    db.suppliers.push(supplier);
    return toSupplier(supplier);
  },

  async updateSupplier(
    id: string,
    patch: Partial<{ name: string; phone: string | null; address: string | null; notes: string | null; is_active: boolean }>,
  ): Promise<Supplier> {
    await wait();
    requirePermission("suppliers", "update");
    const supplier = db.suppliers.find((row) => row.id === id);
    if (!supplier) throw new ApiError(404, "NOT_FOUND", "Supplier tidak ditemukan.");
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) throw new ApiError(400, "VALIDATION_ERROR", "Nama supplier wajib diisi.", [{ field: "name" }]);
      if (name.length > 120) {
        throw new ApiError(400, "VALIDATION_ERROR", "Nama supplier maksimal 120 karakter.", [{ field: "name" }]);
      }
      if (db.suppliers.some((row) => row.id !== id && row.name.trim().toLowerCase() === name.toLowerCase())) {
        throw new ApiError(409, "DUPLICATE_SUPPLIER", "Nama supplier sudah terdaftar.", [{ field: "name" }]);
      }
      supplier.name = name;
    }
    if (patch.phone !== undefined) {
      const phone = patch.phone?.trim() || null;
      if (phone && phone.length > 30) {
        throw new ApiError(400, "VALIDATION_ERROR", "No. HP maksimal 30 karakter.", [{ field: "phone" }]);
      }
      supplier.phone = phone;
    }
    if (patch.address !== undefined) supplier.address = patch.address?.trim() || null;
    if (patch.notes !== undefined) supplier.notes = patch.notes?.trim() || null;
    if (patch.is_active !== undefined) supplier.is_active = patch.is_active;
    supplier.updated_at = nowIso();
    return toSupplier(supplier);
  },

  async deleteSupplier(id: string): Promise<SupplierDeleteResult> {
    await wait();
    requirePermission("suppliers", "delete");
    const supplier = db.suppliers.find((row) => row.id === id);
    if (!supplier) throw new ApiError(404, "NOT_FOUND", "Supplier tidak ditemukan.");
    if (supplierReceiptsCount(id) > 0) {
      supplier.is_active = false;
      supplier.updated_at = nowIso();
      return { id, action: "deactivated", is_active: false };
    }
    db.suppliers = db.suppliers.filter((row) => row.id !== id);
    return { id, action: "deleted", is_active: false };
  },

  async listStockIns(params: StockInListParams = {}): Promise<Paginated<StockInReceipt>> {
    await wait();
    requirePermission("stock_in", "view");
    let rows = [...db.stockInReceipts].sort(
      (a, b) =>
        new Date(b.received_at).getTime() - new Date(a.received_at).getTime() ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    if (params.catalog_item_id) {
      rows = rows.filter((receipt) =>
        stockInRows(receipt.id).some((item) => item.catalog_item_id === params.catalog_item_id),
      );
    }
    if (params.supplier_id) {
      rows = rows.filter((receipt) => receipt.supplier_id === params.supplier_id);
    }
    if (params.from) rows = rows.filter((receipt) => wibDateKey(receipt.received_at) >= params.from!);
    if (params.to) rows = rows.filter((receipt) => wibDateKey(receipt.received_at) <= params.to!);
    if (params.q) {
      const q = params.q.trim().toLowerCase();
      rows = rows.filter((receipt) => {
        if (
          receipt.receipt_number.toLowerCase().includes(q) ||
          (receipt.supplier_name ?? "").toLowerCase().includes(q) ||
          (receipt.reference_no ?? "").toLowerCase().includes(q)
        ) {
          return true;
        }
        return stockInRows(receipt.id).some((row) => {
          const item = db.catalogItems.find((catalogItem) => catalogItem.id === row.catalog_item_id);
          return (
            (item?.name ?? "").toLowerCase().includes(q) || (item?.sku ?? "").toLowerCase().includes(q)
          );
        });
      });
    }
    return paginate(rows.map(toStockInReceipt), params);
  },

  async getStockIn(id: string): Promise<StockInReceiptDetail> {
    await wait();
    requirePermission("stock_in", "view");
    const receipt = db.stockInReceipts.find((row) => row.id === id);
    if (!receipt) throw new ApiError(404, "NOT_FOUND", "Nota stok masuk tidak ditemukan.");
    return toStockInReceiptDetail(receipt);
  },

  async createStockIn(input: StockInInput): Promise<StockInReceiptDetail> {
    await wait();
    const actor = requirePermission("stock_in", "create");
    const idempotencyKey = input.idempotency_key?.trim() || null;
    if (idempotencyKey && idempotencyKey.length > 64) {
      throw new ApiError(400, "VALIDATION_ERROR", "Idempotency-Key maksimal 64 karakter.", [
        { field: "Idempotency-Key" },
      ]);
    }
    const payloadHash = hashPayload({
      supplier_id: input.supplier_id ?? null,
      supplier_name: input.supplier_name?.trim() || null,
      reference_no: input.reference_no?.trim() || null,
      notes: input.notes?.trim() || null,
      received_at: input.received_at ? new Date(input.received_at).toISOString() : null,
      items: input.items.map((line) => ({
        catalog_item_id: line.catalog_item_id,
        quantity: line.quantity,
        unit_cost: line.unit_cost ?? null,
      })),
    });
    if (idempotencyKey) {
      const existing = db.stockInIdempotency.get(idempotencyKey);
      if (existing) {
        if (existing.hash !== payloadHash) {
          throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "Idempotency-Key sudah dipakai dengan payload berbeda.");
        }
        const existingReceipt = db.stockInReceipts.find((row) => row.id === existing.receiptId);
        if (existingReceipt) return toStockInReceiptDetail(existingReceipt);
      }
    }
    let selectedSupplier: SupplierRecord | null = null;
    if (input.supplier_id !== undefined && input.supplier_id !== null) {
      const supplier = supplierById(input.supplier_id);
      if (!supplier || !supplier.is_active) {
        throw new ApiError(400, "VALIDATION_ERROR", "Supplier tidak ditemukan atau nonaktif.", [{ field: "supplier_id" }]);
      }
      selectedSupplier = supplier;
    }
    if (!input.items || input.items.length === 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "Nota stok masuk wajib memiliki minimal 1 baris item.", [{ field: "items" }]);
    }
    const seenIds = new Set<string>();
    const duplicateDetails: Array<Record<string, unknown>> = [];
    input.items.forEach((line, index) => {
      if (seenIds.has(line.catalog_item_id)) {
        duplicateDetails.push({
          field: `items[${index}].catalog_item_id`,
          message: "Sparepart yang sama tidak boleh muncul lebih dari satu baris.",
          item_id: line.catalog_item_id,
        });
      }
      seenIds.add(line.catalog_item_id);
    });
    if (duplicateDetails.length > 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "Terdapat sparepart duplikat dalam satu nota stok masuk.", duplicateDetails);
    }
    const invalidDetails: Array<Record<string, unknown>> = [];
    input.items.forEach((line, index) => {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        invalidDetails.push({ field: `items[${index}].quantity` });
      }
      if (line.unit_cost !== undefined && line.unit_cost !== null && (line.unit_cost < 0 || !Number.isInteger(line.unit_cost))) {
        invalidDetails.push({ field: `items[${index}].unit_cost` });
      }
      const item = db.catalogItems.find((row) => row.id === line.catalog_item_id);
      if (!item) {
        invalidDetails.push({ field: `items[${index}].catalog_item_id`, message: "Item katalog tidak ditemukan.", item_id: line.catalog_item_id });
      } else if (item.type !== "part") {
        invalidDetails.push({
          field: `items[${index}].catalog_item_id`,
          message: "Stok masuk hanya dapat dicatat untuk item bertipe sparepart.",
          item_id: line.catalog_item_id,
          item_name: item.name,
        });
      }
    });
    if (invalidDetails.length > 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "Terdapat baris stok masuk yang tidak valid.", invalidDetails);
    }

    const receivedAt = input.received_at ?? nowIso();
    const now = nowIso();
    const prefix = `SIN-${wibDateKey(receivedAt).replace(/-/g, "")}-`;
    const maxTail = db.stockInReceipts
      .filter((row) => row.receipt_number.startsWith(prefix))
      .reduce((max, row) => {
        const tail = Number(row.receipt_number.slice(prefix.length));
        return Number.isFinite(tail) && tail > max ? tail : max;
      }, 0);
    const receiptNumber = `${prefix}${String(maxTail + 1).padStart(4, "0")}`;

    const lines = input.items.map((line, index) => {
      const item = db.catalogItems.find((row) => row.id === line.catalog_item_id)!;
      const previousStockQty = item.stock_qty ?? 0;
      const previousCostPrice = item.cost_price;
      const unitCost = line.unit_cost ?? null;
      const newStockQty = previousStockQty + line.quantity;
      const newCostPrice = calculateWeightedAverageCost(previousStockQty, previousCostPrice, line.quantity, unitCost);
      const lineTotal = unitCost === null ? null : line.quantity * unitCost;
      return { item, quantity: line.quantity, unitCost, lineTotal, previousStockQty, newStockQty, previousCostPrice, newCostPrice, index };
    });
    const totalCost = lines.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0);
    const legacySupplierName =
      input.supplier_id === undefined ? input.supplier_name?.trim() || null : null;
    const receipt: StockInReceiptRecord = {
      id: nextId("sinr"),
      receipt_number: receiptNumber,
      supplier_id: selectedSupplier?.id ?? null,
      supplier_name: selectedSupplier?.name ?? legacySupplierName,
      reference_no: input.reference_no?.trim() || null,
      notes: input.notes?.trim() || null,
      total_cost: totalCost,
      received_at: receivedAt,
      created_by: actor.id,
      created_at: now,
    };
    db.stockInReceipts.push(receipt);
    for (const line of lines) {
      db.stockInItems.push({
        id: nextId("sini"),
        receipt_id: receipt.id,
        catalog_item_id: line.item.id,
        quantity: line.quantity,
        unit_cost: line.unitCost,
        line_total: line.lineTotal,
        previous_stock_qty: line.previousStockQty,
        new_stock_qty: line.newStockQty,
        previous_cost_price: line.previousCostPrice,
        new_cost_price: line.newCostPrice,
      });
      line.item.stock_qty = line.newStockQty;
      line.item.cost_price = line.newCostPrice;
    }
    if (idempotencyKey) {
      db.stockInIdempotency.set(idempotencyKey, { hash: payloadHash, receiptId: receipt.id });
    }
    return toStockInReceiptDetail(receipt);
  },

  async listCustomers(params: CustomerListParams = {}): Promise<Paginated<Customer>> {
    await wait();
    requirePermission("customers", "view");
    let rows = [...db.customers];
    if (params.is_active !== undefined) rows = rows.filter((customer) => customer.is_active === params.is_active);
    if (params.q) {
      const raw = params.q.trim().toLowerCase();
      const digits = raw.replace(/\D/g, "");
      const plate = normalizePlate(params.q);
      rows = rows.filter((customer) => {
        const customerVehicles = db.vehicles.filter((vehicle) => vehicle.customer_id === customer.id);
        const nameMatch = customer.name.toLowerCase().includes(raw);
        const phoneDigits = (customer.phone ?? "").replace(/\D/g, "");
        const phoneMatch = digits.length > 0 && phoneDigits.includes(digits);
        const plateMatch =
          plate.length > 0 &&
          customerVehicles.some(
            (vehicle) =>
              vehicle.plate_normalized.includes(plate) ||
              vehicle.plate_number.toLowerCase().includes(raw),
          );
        return nameMatch || phoneMatch || plateMatch;
      });
    }
    rows.sort((a, b) => a.name.localeCompare(b.name, "id"));
    return paginate(rows.map(toCustomerSummary), params);
  },

  async getCustomer(id: string): Promise<CustomerDetail> {
    await wait();
    requirePermission("customers", "view");
    const customer = db.customers.find((row) => row.id === id);
    if (!customer) throw new ApiError(404, "NOT_FOUND", "Pelanggan tidak ditemukan.");
    return toCustomerDetail(customer);
  },

  async createCustomer(input: CustomerInput): Promise<CustomerDetail> {
    await wait();
    requirePermission("customers", "create");
    if (!input.name.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Nama pelanggan wajib diisi.", [{ field: "name" }]);
    let initialVehicle: VehicleRecord | null = null;
    if (input.initial_vehicle) {
      const v = input.initial_vehicle;
      if (!v.plate_number.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Plat nomor wajib diisi.", [{ field: "initial_vehicle.plate_number" }]);
      if (!v.brand.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Merk kendaraan wajib diisi.", [{ field: "initial_vehicle.brand" }]);
      if (!v.model.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Model kendaraan wajib diisi.", [{ field: "initial_vehicle.model" }]);
      validateVehicleAttributes({ year: v.year ?? null, last_odometer_km: v.last_odometer_km ?? null }, "initial_vehicle");
      const normalized = normalizePlate(v.plate_number);
      if (db.vehicles.some((row) => row.plate_normalized === normalized)) {
        throw new ApiError(409, "DUPLICATE_PLATE", "Plat nomor sudah terdaftar.");
      }
      initialVehicle = {
        id: nextId("veh"),
        customer_id: "",
        plate_number: formatPlate(v.plate_number),
        plate_normalized: normalized,
        brand: v.brand.trim(),
        model: v.model.trim(),
        year: v.year ?? null,
        color: v.color?.trim() || null,
        last_odometer_km: v.last_odometer_km ?? null,
        notes: v.notes ?? null,
        is_active: true,
      };
    }
    const customer: CustomerRecord = {
      id: nextId("cust"),
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      notes: input.notes?.trim() || null,
      is_active: true,
      created_at: nowIso(),
    };
    db.customers.push(customer);
    if (initialVehicle) {
      initialVehicle.customer_id = customer.id;
      db.vehicles.push(initialVehicle);
    }
    return toCustomerDetail(customer);
  },

  async updateCustomer(id: string, patch: Partial<{ name: string; phone: string | null; notes: string | null; is_active: boolean }>): Promise<CustomerDetail> {
    await wait();
    requirePermission("customers", "update");
    const customer = db.customers.find((row) => row.id === id);
    if (!customer) throw new ApiError(404, "NOT_FOUND", "Pelanggan tidak ditemukan.");
    if (patch.name !== undefined) {
      if (!patch.name.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Nama pelanggan wajib diisi.", [{ field: "name" }]);
      customer.name = patch.name.trim();
    }
    if (patch.phone !== undefined) customer.phone = patch.phone?.trim() || null;
    if (patch.notes !== undefined) customer.notes = patch.notes?.trim() || null;
    if (patch.is_active !== undefined) customer.is_active = patch.is_active;
    return toCustomerDetail(customer);
  },

  async listVehicles(params: VehicleListParams = {}): Promise<Paginated<Vehicle>> {
    await wait();
    requirePermission("customers", "view");
    let rows = [...db.vehicles];
    if (params.customer_id) rows = rows.filter((vehicle) => vehicle.customer_id === params.customer_id);
    if (params.q) {
      const raw = params.q.trim().toLowerCase();
      const plate = normalizePlate(params.q);
      const digits = raw.replace(/\D/g, "");
      rows = rows.filter((vehicle) => {
        const customer = customerById(vehicle.customer_id);
        const plateMatch = plate.length > 0 && vehicle.plate_normalized.includes(plate);
        const modelMatch =
          vehicle.brand.toLowerCase().includes(raw) ||
          vehicle.model.toLowerCase().includes(raw) ||
          `${vehicle.brand} ${vehicle.model}`.toLowerCase().includes(raw);
        const nameMatch = (customer?.name ?? "").toLowerCase().includes(raw);
        const phoneDigits = (customer?.phone ?? "").replace(/\D/g, "");
        const phoneMatch = digits.length > 0 && phoneDigits.includes(digits);
        return plateMatch || modelMatch || nameMatch || phoneMatch;
      });
    }
    rows.sort((a, b) => a.plate_number.localeCompare(b.plate_number));
    return paginate(rows.map(toVehicle), params);
  },

  async getVehicle(id: string): Promise<Vehicle> {
    await wait();
    requirePermission("customers", "view");
    const vehicle = vehicleById(id);
    if (!vehicle) throw new ApiError(404, "NOT_FOUND", "Kendaraan tidak ditemukan.");
    return toVehicle(vehicle);
  },

  async createVehicle(input: VehicleInput): Promise<Vehicle> {
    await wait();
    requirePermission("customers", "create");
    if (!input.customer_id || !customerById(input.customer_id)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Pelanggan tidak ditemukan.", [{ field: "customer_id" }]);
    }
    if (!input.plate_number.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Plat nomor wajib diisi.", [{ field: "plate_number" }]);
    if (!input.brand.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Merk kendaraan wajib diisi.", [{ field: "brand" }]);
    if (!input.model.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Model kendaraan wajib diisi.", [{ field: "model" }]);
    const normalized = normalizePlate(input.plate_number);
    if (db.vehicles.some((row) => row.plate_normalized === normalized)) {
      throw new ApiError(409, "DUPLICATE_PLATE", "Plat nomor sudah terdaftar.");
    }
    validateVehicleAttributes({ year: input.year ?? null, last_odometer_km: input.last_odometer_km ?? null });
    const vehicleRecord: VehicleRecord = {
      id: nextId("veh"),
      customer_id: input.customer_id,
      plate_number: formatPlate(input.plate_number),
      plate_normalized: normalized,
      brand: input.brand.trim(),
      model: input.model.trim(),
      year: input.year ?? null,
      color: input.color?.trim() || null,
      last_odometer_km: input.last_odometer_km ?? null,
      notes: input.notes?.trim() || null,
      is_active: true,
    };
    db.vehicles.push(vehicleRecord);
    return toVehicle(vehicleRecord);
  },

  async updateVehicle(id: string, patch: Partial<VehicleInput>): Promise<Vehicle> {
    await wait();
    requirePermission("customers", "update");
    const vehicle = db.vehicles.find((row) => row.id === id);
    if (!vehicle) throw new ApiError(404, "NOT_FOUND", "Kendaraan tidak ditemukan.");
    if (patch.plate_number !== undefined) {
      if (!patch.plate_number.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Plat nomor wajib diisi.", [{ field: "plate_number" }]);
      const normalized = normalizePlate(patch.plate_number);
      if (db.vehicles.some((row) => row.id !== id && row.plate_normalized === normalized)) {
        throw new ApiError(409, "DUPLICATE_PLATE", "Plat nomor sudah terdaftar.");
      }
      vehicle.plate_number = formatPlate(patch.plate_number);
      vehicle.plate_normalized = normalized;
    }
    if (patch.brand !== undefined) {
      if (!patch.brand.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Merk kendaraan wajib diisi.", [{ field: "brand" }]);
      vehicle.brand = patch.brand.trim();
    }
    if (patch.model !== undefined) {
      if (!patch.model.trim()) throw new ApiError(400, "VALIDATION_ERROR", "Model kendaraan wajib diisi.", [{ field: "model" }]);
      vehicle.model = patch.model.trim();
    }
    if (patch.year !== undefined) {
      validateVehicleAttributes({ year: patch.year });
      vehicle.year = patch.year;
    }
    if (patch.color !== undefined) vehicle.color = patch.color?.trim() || null;
    if (patch.last_odometer_km !== undefined) {
      validateVehicleAttributes({ last_odometer_km: patch.last_odometer_km });
      vehicle.last_odometer_km = patch.last_odometer_km;
    }
    if (patch.notes !== undefined) vehicle.notes = patch.notes?.trim() || null;
    return toVehicle(vehicle);
  },

  async getVehicleHistory(
    id: string,
    params: { page?: number; limit?: number; include_voided?: boolean } = {},
  ): Promise<Paginated<VehicleHistory["transactions"][number]> & { vehicle: VehicleHistory["vehicle"]; summary: VehicleHistory["summary"] }> {
    await wait();
    requirePermission("customers", "view");
    const vehicle = vehicleById(id);
    if (!vehicle) throw new ApiError(404, "NOT_FOUND", "Kendaraan tidak ditemukan.");
    const customer = customerById(vehicle.customer_id);
    const includeVoided = params.include_voided ?? true;
    const all = db.transactions
      .filter((trx) => trx.vehicle_id === id)
      .sort((a, b) => new Date(b.transacted_at).getTime() - new Date(a.transacted_at).getTime());
    const completed = all.filter((trx) => trx.status === "completed");
    const filtered = includeVoided ? all : completed;
    const page = paginate(filtered, params);
    return {
      ...page,
      data: page.data.map((trx) => ({
        id: trx.id,
        invoice_number: trx.invoice_number,
        transacted_at: trx.transacted_at,
        odometer_km: trx.odometer_km,
        status: trx.status,
        payment_method: trx.payment_method,
        total_amount: trx.total_amount,
        notes: trx.notes,
        void_reason: trx.void_reason,
        cashier_name: userById(trx.cashier_id)?.name ?? "—",
        items: trx.items.map((item) => ({
          item_type: item.item_type,
          item_name: item.item_name,
          item_unit: item.item_unit,
          quantity: item.quantity,
          unit_price: item.unit_price,
          line_total: item.line_total,
        })),
      })),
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
        total_spent: completed.reduce((sum, trx) => sum + trx.total_amount, 0),
        last_visit_at: completed[0]?.transacted_at ?? null,
      },
    };
  },

  async listTransactions(params: TransactionListParams = {}): Promise<Paginated<TransactionSummary>> {
    await wait();
    requirePermission("transactions", "view");
    let rows = [...db.transactions].sort(
      (a, b) => new Date(b.transacted_at).getTime() - new Date(a.transacted_at).getTime(),
    );
    if (params.from) rows = rows.filter((trx) => wibDateKey(trx.transacted_at) >= params.from!);
    if (params.to) rows = rows.filter((trx) => wibDateKey(trx.transacted_at) <= params.to!);
    if (params.payment_method && params.payment_method !== "all") {
      rows = rows.filter((trx) => trx.payment_method === params.payment_method);
    }
    if (params.status && params.status !== "all") rows = rows.filter((trx) => trx.status === params.status);
    if (params.customer_id) rows = rows.filter((trx) => trx.customer_id === params.customer_id);
    if (params.vehicle_id) rows = rows.filter((trx) => trx.vehicle_id === params.vehicle_id);
    if (params.q) {
      const q = params.q.trim().toLowerCase();
      const plate = normalizePlate(params.q);
      rows = rows.filter((trx) => {
        const customer = customerById(trx.customer_id);
        const vehicle = vehicleById(trx.vehicle_id);
        return (
          trx.invoice_number.toLowerCase().includes(q) ||
          (customer?.name ?? "").toLowerCase().includes(q) ||
          (vehicle?.plate_number ?? "").toLowerCase().includes(q) ||
          (plate.length > 0 && (vehicle?.plate_normalized ?? "").includes(plate))
        );
      });
    }
    const page = paginate(rows, params);
    return {
      ...page,
      data: page.data.map((trx) => {
        const customer = customerById(trx.customer_id);
        const vehicle = vehicleById(trx.vehicle_id);
        return {
          id: trx.id,
          invoice_number: trx.invoice_number,
          transacted_at: trx.transacted_at,
          customer_id: trx.customer_id,
          customer_name: customer?.name ?? null,
          vehicle_id: trx.vehicle_id,
          plate_number: vehicle?.plate_number ?? null,
          cashier_name: userById(trx.cashier_id)?.name ?? "—",
          item_count: trx.items.reduce((sum, item) => sum + item.quantity, 0),
          total_amount: trx.total_amount,
          rounding_adjustment: trx.rounding_adjustment ?? 0,
          payment_method: trx.payment_method,
          status: trx.status,
        };
      }),
    };
  },

  async getTransaction(id: string): Promise<TransactionDetail> {
    await wait();
    requirePermission("transactions", "view");
    const trx = db.transactions.find((row) => row.id === id);
    if (!trx) throw new ApiError(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
    return transactionDetail(trx);
  },

  async createTransaction(input: {
    customer_id?: string | null;
    vehicle_id?: string | null;
    odometer_km?: number | null;
    discount_amount?: number;
    payment_method: PaymentMethod;
    paid_amount?: number;
    notes?: string | null;
    items: Array<{ catalog_item_id: string; quantity: number; notes?: string | null }>;
    idempotency_key?: string;
  }): Promise<TransactionDetail> {
    await wait();
    const actor = requirePermission("transactions", "create");
    if (!input.items || input.items.length === 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "Transaksi wajib memiliki minimal 1 item.", [{ field: "items" }]);
    }
    const payloadHash = hashPayload({
      customer_id: input.customer_id ?? null,
      vehicle_id: input.vehicle_id ?? null,
      odometer_km: input.odometer_km ?? null,
      discount_amount: input.discount_amount ?? 0,
      payment_method: input.payment_method,
      paid_amount: input.paid_amount ?? null,
      notes: input.notes ?? null,
      items: input.items,
    });
    if (input.idempotency_key) {
      const existing = db.idempotency.get(input.idempotency_key);
      if (existing) {
        if (existing.hash !== payloadHash) {
          throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "Idempotency-Key sudah dipakai dengan payload berbeda.");
        }
        const trx = db.transactions.find((row) => row.id === existing.transactionId);
        if (trx) return transactionDetail(trx);
      }
    }

    let customerId = input.customer_id ?? null;
    if (customerId && !customerById(customerId)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Pelanggan tidak ditemukan.", [{ field: "customer_id" }]);
    }
    if (input.vehicle_id) {
      const vehicle = vehicleById(input.vehicle_id);
      if (!vehicle) {
        throw new ApiError(400, "VALIDATION_ERROR", "Kendaraan tidak ditemukan.", [{ field: "vehicle_id" }]);
      }
      if (customerId && vehicle.customer_id !== customerId) {
        throw new ApiError(400, "VALIDATION_ERROR", "Pelanggan tidak sesuai dengan pemilik kendaraan.", [{ field: "customer_id" }]);
      }
      if (!customerId) customerId = vehicle.customer_id;
    }

    const resolvedItems: TransactionItemRecord[] = [];
    const stockRequests = new Map<string, number>();
    for (let index = 0; index < input.items.length; index += 1) {
      const line = input.items[index];
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new ApiError(400, "VALIDATION_ERROR", "Jumlah item harus bilangan bulat > 0.", [{ field: `items[${index}].quantity` }]);
      }
      const item = db.catalogItems.find((row) => row.id === line.catalog_item_id);
      if (!item || !item.is_active) {
        throw new ApiError(400, "VALIDATION_ERROR", "Item katalog tidak ditemukan atau nonaktif.", [{ field: `items[${index}].catalog_item_id` }]);
      }
      if (item.type === "part") {
        stockRequests.set(item.id, (stockRequests.get(item.id) ?? 0) + line.quantity);
      }
      resolvedItems.push({
        id: nextId("txi"),
        catalog_item_id: item.id,
        item_type: item.type,
        item_name: item.name,
        item_unit: item.unit,
        quantity: line.quantity,
        unit_price: item.sell_price,
        line_total: item.sell_price * line.quantity,
        unit_cost: item.cost_price,
        notes: line.notes ?? null,
      });
    }
    for (const [itemId, requested] of stockRequests) {
      const item = db.catalogItems.find((row) => row.id === itemId)!;
      const available = item.stock_qty ?? 0;
      if (available < requested) {
        throw new ApiError(409, "INSUFFICIENT_STOCK", "Stok sparepart tidak mencukupi.", [
          {
            field: `items[${input.items.findIndex((line) => line.catalog_item_id === itemId)}].quantity`,
            item_id: item.id,
            item_name: item.name,
            requested,
            available,
          },
        ]);
      }
    }

    const subtotal = resolvedItems.reduce((sum, line) => sum + line.line_total, 0);
    const discount = input.discount_amount ?? 0;
    if (!Number.isInteger(discount) || discount < 0 || discount > subtotal) {
      throw new ApiError(400, "VALIDATION_ERROR", "Diskon harus 0 sampai subtotal.", [{ field: "discount_amount" }]);
    }
    const taxAmount = Math.round(((subtotal - discount) * (db.settings.tax_rate_percent ?? 0)) / 100);
    const totalAmount = subtotal - discount + taxAmount;
    const roundingAdjustment = calculateRoundingAdjustment(totalAmount, input.payment_method, {
      enabled: db.settings.cash_rounding_enabled ?? true,
      unit: db.settings.cash_rounding_unit ?? 100,
      mode: db.settings.cash_rounding_mode ?? "nearest",
    });
    const payable = payableAmount(totalAmount, roundingAdjustment);
    let paidAmount: number;
    let changeAmount: number;
    if (input.payment_method === "cash") {
      paidAmount = input.paid_amount ?? 0;
      if (paidAmount < payable) {
        throw new ApiError(422, "INVALID_PAYMENT_AMOUNT", "Nominal bayar tunai kurang dari total.", [
          { field: "paid_amount", total_amount: payable, paid_amount: paidAmount },
        ]);
      }
      changeAmount = paidAmount - payable;
    } else {
      paidAmount = totalAmount;
      changeAmount = 0;
    }

    for (const [itemId, requested] of stockRequests) {
      const item = db.catalogItems.find((row) => row.id === itemId)!;
      item.stock_qty = (item.stock_qty ?? 0) - requested;
    }
    if (input.vehicle_id && input.odometer_km !== undefined && input.odometer_km !== null) {
      const vehicle = vehicleById(input.vehicle_id)!;
      if (vehicle.last_odometer_km === null || input.odometer_km > vehicle.last_odometer_km) {
        vehicle.last_odometer_km = input.odometer_km;
      }
    }
    const dateKey = todayWib(new Date());
    const sameDayCount = db.transactions.filter((trx) => trx.invoice_number.includes(dateKey.replace(/-/g, ""))).length;
    const trx: TransactionRecord = {
      id: nextId("trx"),
      invoice_number: `INV-${dateKey.replace(/-/g, "")}-${String(sameDayCount + 1).padStart(4, "0")}`,
      transacted_at: nowWibIso(),
      customer_id: customerId,
      vehicle_id: input.vehicle_id ?? null,
      odometer_km: input.odometer_km ?? null,
      status: "completed",
      payment_method: input.payment_method,
      subtotal,
      discount_amount: discount,
      tax_amount: taxAmount,
      total_amount: totalAmount,
      rounding_adjustment: roundingAdjustment,
      paid_amount: paidAmount,
      change_amount: changeAmount,
      notes: input.notes?.trim() || null,
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: actor.id,
      items: resolvedItems,
    };
    db.transactions.push(trx);
    if (input.idempotency_key) {
      db.idempotency.set(input.idempotency_key, { hash: payloadHash, transactionId: trx.id });
    }
    return transactionDetail(trx);
  },

  async voidTransaction(
    id: string,
    voidReason: string,
  ): Promise<{
    id: string;
    invoice_number: string;
    status: TransactionStatus;
    void_reason: string;
    voided_at: string;
    restocked_items_count: number;
  }> {
    await wait();
    const actor = requirePermission("transactions", "delete");
    const trx = db.transactions.find((row) => row.id === id);
    if (!trx) throw new ApiError(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
    if (trx.status === "voided") throw new ApiError(409, "ALREADY_VOIDED", "Transaksi sudah dibatalkan.");
    if (!voidReason || voidReason.trim().length < 3) {
      throw new ApiError(400, "VALIDATION_ERROR", "Alasan pembatalan minimal 3 karakter.", [{ field: "void_reason" }]);
    }
    const restockLines = trx.items.filter((item) => item.item_type === "part");
    for (const line of restockLines) {
      const item = db.catalogItems.find((row) => row.id === line.catalog_item_id);
      if (item) item.stock_qty = (item.stock_qty ?? 0) + line.quantity;
    }
    trx.status = "voided";
    trx.void_reason = voidReason.trim();
    trx.voided_at = nowIso();
    trx.voided_by = actor.id;
    return {
      id: trx.id,
      invoice_number: trx.invoice_number,
      status: trx.status,
      void_reason: trx.void_reason,
      voided_at: trx.voided_at,
      restocked_items_count: restockLines.length,
    };
  },

  async getDashboard(date?: string): Promise<DashboardData> {
    await wait();
    requirePermission("reports", "view");
    const targetDate = date ?? DEMO_TODAY;
    const todaysCompleted = db.transactions.filter(
      (trx) => trx.status === "completed" && wibDateKey(trx.transacted_at) === targetDate,
    );
    const today_revenue = todaysCompleted.reduce((sum, trx) => sum + trx.total_amount, 0);
    const lowStockItems = db.catalogItems
      .filter((item) => item.is_active && isLowStock(item))
      .map((item) => ({
        id: item.id,
        name: item.name,
        stock_qty: item.stock_qty ?? 0,
        min_stock: item.min_stock ?? 0,
        unit: item.unit,
      }));
    const recent = db.transactions
      .filter((trx) => wibDateKey(trx.transacted_at) === targetDate)
      .sort((a, b) => new Date(b.transacted_at).getTime() - new Date(a.transacted_at).getTime())
      .slice(0, 5)
      .map((trx) => {
        const customer = customerById(trx.customer_id);
        const vehicle = vehicleById(trx.vehicle_id);
        return {
          id: trx.id,
          invoice_number: trx.invoice_number,
          plate_number: vehicle?.plate_number ?? null,
          customer_name: customer?.name ?? null,
          total_amount: trx.total_amount,
          payment_method: trx.payment_method,
          status: trx.status,
          transacted_at: trx.transacted_at,
        };
      });
    return {
      today_revenue,
      today_transactions_count: todaysCompleted.length,
      today_estimated_gross_profit: estimateGrossProfit(todaysCompleted),
      low_stock_count: lowStockItems.length,
      low_stock_items: lowStockItems,
      recent_transactions: recent,
    };
  },

  async getSalesReport(from: string, to: string): Promise<SalesReport> {
    await wait();
    requirePermission("reports", "view");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Format tanggal harus YYYY-MM-DD.", [{ field: "from" }]);
    }
    if (from > to) {
      throw new ApiError(400, "VALIDATION_ERROR", "Tanggal mulai harus sebelum tanggal akhir.", [{ field: "from" }]);
    }
    return computeSalesReport(from, to);
  },

  async exportSalesReport(from: string, to: string, format: "xlsx" | "pdf"): Promise<SalesReportExport> {
    await wait();
    requirePermission("reports", "view");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Format tanggal harus YYYY-MM-DD.", [{ field: "from" }]);
    }
    if (from > to) {
      throw new ApiError(400, "VALIDATION_ERROR", "Tanggal mulai harus sebelum tanggal akhir.", [{ field: "from" }]);
    }
    if (format !== "xlsx" && format !== "pdf") {
      throw new ApiError(400, "VALIDATION_ERROR", "Format ekspor harus xlsx atau pdf.", [{ field: "format" }]);
    }
    throw new ApiError(
      503,
      "EXPORT_UNAVAILABLE",
      "Ekspor laporan tersedia saat aplikasi terhubung ke server backend.",
    );
  },

  async listAuditLogs(params: AuditLogListParams = {}): Promise<Paginated<AuditLogItem>> {
    await wait();
    requirePermission("audit_logs", "view");
    const fromMs = auditBoundary(params.from, "from");
    const toMs = auditBoundary(params.to, "to");
    let rows = [...db.auditLogs];
    if (fromMs !== undefined) rows = rows.filter((row) => new Date(row.created_at).getTime() >= fromMs);
    if (toMs !== undefined) rows = rows.filter((row) => new Date(row.created_at).getTime() < toMs);
    if (params.actor_id) rows = rows.filter((row) => row.actor_id === params.actor_id);
    if (params.entity_type) {
      const entityType = params.entity_type.trim().toLowerCase();
      rows = rows.filter((row) => row.entity_type === entityType);
    } else if (params.module) {
      const moduleKey = params.module.trim().toLowerCase();
      const entityTypes = AUDIT_MODULE_ENTITY_TYPES[moduleKey] ?? [moduleKey];
      rows = rows.filter((row) => entityTypes.includes(row.entity_type));
    }
    if (params.action) rows = rows.filter((row) => row.action === params.action);
    if (params.q) {
      const q = params.q.trim().toLowerCase();
      rows = rows.filter((row) => {
        const haystack = [
          row.summary,
          row.action,
          row.entity_type,
          row.entity_id,
          row.actor_name ?? "",
          row.actor_username ?? "",
          JSON.stringify(row.metadata),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }
    rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id.localeCompare(a.id));
    const page = paginate(rows, params);
    return { data: page.data.map(toAuditLogItem), meta: page.meta };
  },

  async getAuditLogOptions(): Promise<AuditFilterOptions> {
    await wait();
    requirePermission("audit_logs", "view");
    const counts = new Map<string, number>();
    for (const row of db.auditLogs) {
      if (!row.actor_id) continue;
      counts.set(row.actor_id, (counts.get(row.actor_id) ?? 0) + 1);
    }
    const actors: AuditActorOption[] = Array.from(counts.entries())
      .map(([id, total]) => {
        const user = db.users.find((item) => item.id === id);
        if (!user) return null;
        const role = findRoleRecordById(user.role_id);
        return {
          id: user.id,
          name: user.name,
          username: user.username,
          role_code: role?.code ?? null,
          role_name: role?.name ?? null,
          total,
        } satisfies AuditActorOption;
      })
      .filter((item): item is AuditActorOption => item !== null)
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    const knownActions = new Set([
      "auth.change-password",
      "user.create",
      "user.update",
      "role.create",
      "role.update",
      "role.delete",
      "role.permissions.update",
      "settings.update",
      "customer.create",
      "customer.update",
      "vehicle.create",
      "vehicle.update",
      "category.create",
      "category.update",
      "supplier.create",
      "supplier.update",
      "supplier.deactivate",
      "supplier.delete",
      "catalog_item.create",
      "catalog_item.update",
      "catalog_item.status",
      "stock_in.create",
      "transaction.create",
      "transaction.void",
      ...db.auditLogs.map((row) => row.action),
    ]);
    return {
      actors,
      modules: AUDIT_MODULES.map((item) => ({
        value: item.value,
        label: auditModuleLabel(item.value),
      })),
      actions: Array.from(knownActions)
        .sort()
        .map((value) => ({ value, label: auditActionLabel(value) })),
    };
  },

  async getSettings(): Promise<Settings> {
    await wait();
    requirePermission("settings", "view");
    return { ...db.settings };
  },

  async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    await wait();
    requirePermission("settings", "update");
    if (patch.receipt_paper_size !== undefined) {
      if (patch.receipt_paper_size !== "58mm" && patch.receipt_paper_size !== "80mm") {
        throw new ApiError(400, "VALIDATION_ERROR", "Ukuran kertas struk harus 58mm atau 80mm.", [{ field: "receipt_paper_size" }]);
      }
      db.settings.receipt_paper_size = patch.receipt_paper_size;
    }
    if (patch.tax_rate_percent !== undefined) {
      if (!Number.isInteger(patch.tax_rate_percent) || patch.tax_rate_percent < 0 || patch.tax_rate_percent > 100) {
        throw new ApiError(400, "VALIDATION_ERROR", "Tarif pajak harus bilangan bulat 0–100%.", [{ field: "tax_rate_percent" }]);
      }
      db.settings.tax_rate_percent = patch.tax_rate_percent;
    }
    if (patch.cash_rounding_enabled !== undefined) {
      db.settings.cash_rounding_enabled = patch.cash_rounding_enabled;
    }
    if (patch.cash_rounding_unit !== undefined) {
      if (![100, 500, 1000].includes(patch.cash_rounding_unit)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Unit pembulatan harus Rp100, Rp500, atau Rp1.000.", [{ field: "cash_rounding_unit" }]);
      }
      db.settings.cash_rounding_unit = patch.cash_rounding_unit;
    }
    if (patch.cash_rounding_mode !== undefined) {
      if (!["nearest", "down", "up"].includes(patch.cash_rounding_mode)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Mode pembulatan tidak dikenal.", [{ field: "cash_rounding_mode" }]);
      }
      db.settings.cash_rounding_mode = patch.cash_rounding_mode;
    }
    const textFields: Array<keyof Settings> = [
      "workshop_name",
      "workshop_address",
      "workshop_phone",
      "receipt_header",
      "receipt_footer",
      "currency",
    ];
    for (const field of textFields) {
      const value = patch[field];
      if (value !== undefined) {
        if (typeof value !== "string") continue;
        if (field === "workshop_name" && !value.trim()) {
          throw new ApiError(400, "VALIDATION_ERROR", "Nama bengkel wajib diisi.", [{ field }]);
        }
        (db.settings[field] as string) = value.trim();
      }
    }
    return { ...db.settings };
  },
};

export type MockAdapter = typeof mockAdapter;

export function formatReportRangeLabel(from: string, to: string): string {
  if (from === to) return formatDate(`${from}T12:00:00+07:00`);
  return `${formatDate(`${from}T12:00:00+07:00`)} – ${formatDate(`${to}T12:00:00+07:00`)}`;
}
