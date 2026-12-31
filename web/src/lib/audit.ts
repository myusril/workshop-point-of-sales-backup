import type { AuditLogItem } from "@/lib/api/types";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";

export const AUDIT_MODULES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "users", label: "Pengguna & Autentikasi" },
  { value: "roles", label: "Peran & Hak Akses" },
  { value: "settings", label: "Pengaturan Bengkel" },
  { value: "customers", label: "Pelanggan" },
  { value: "vehicles", label: "Kendaraan" },
  { value: "catalog", label: "Katalog & Kategori" },
  { value: "suppliers", label: "Supplier" },
  { value: "stock_in", label: "Stok Masuk" },
  { value: "transactions", label: "Transaksi" },
];

const MODULE_LABELS: Record<string, string> = {
  ...Object.fromEntries(AUDIT_MODULES.map((item) => [item.value, item.label])),
  audit_logs: "Lihat Log Aktivitas",
};

const ENTITY_TYPE_TO_MODULE: Record<string, string> = {
  user: "users",
  role: "roles",
  settings: "settings",
  customer: "customers",
  vehicle: "vehicles",
  service_category: "catalog",
  catalog_item: "catalog",
  supplier: "suppliers",
  stock_in_receipt: "stock_in",
  transaction: "transactions",
};

const ACTION_LABELS: Record<string, string> = {
  "auth.change-password": "Mengubah Kata Sandi",
  "user.create": "Menambah Pengguna",
  "user.update": "Mengubah Pengguna",
  "role.create": "Menambah Peran",
  "role.update": "Mengubah Peran",
  "role.delete": "Menghapus Peran",
  "role.permissions.update": "Mengubah Hak Akses",
  "settings.update": "Mengubah Pengaturan",
  "customer.create": "Menambah Pelanggan",
  "customer.update": "Mengubah Pelanggan",
  "vehicle.create": "Menambah Kendaraan",
  "vehicle.update": "Mengubah Kendaraan",
  "category.create": "Menambah Kategori",
  "category.update": "Mengubah Kategori",
  "supplier.create": "Menambah Supplier",
  "supplier.update": "Mengubah Supplier",
  "supplier.deactivate": "Menonaktifkan Supplier",
  "supplier.delete": "Menghapus Supplier",
  "catalog_item.create": "Menambah Item Katalog",
  "catalog_item.update": "Mengubah Item Katalog",
  "catalog_item.status": "Mengubah Status Item",
  "stock_in.create": "Mencatat Stok Masuk",
  "transaction.create": "Membuat Transaksi",
  "transaction.void": "Membatalkan Transaksi",
  "pos.create": "Membuat Transaksi",
  "pos.void": "Membatalkan Transaksi",
};

const PERMISSION_ACTION_LABELS: Record<string, string> = {
  view: "Lihat",
  create: "Tambah",
  update: "Ubah",
  delete: "Hapus",
};

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|hash|token|secret|authorization|api[_-]?key|credential|private[_-]?key)/i;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FIELD_LABELS: Record<string, string> = {
  name: "Nama",
  entity_name: "Nama",
  phone: "Nomor Telepon",
  phone_normalized: "Nomor Telepon",
  notes: "Catatan",
  is_active: "Status Aktif",
  role_code: "Peran",
  role: "Peran",
  role_name: "Peran",
  username: "Nama Pengguna",
  plate_number: "Plat Nomor",
  plate_normalized: "Plat Nomor",
  brand: "Merek",
  model: "Model",
  year: "Tahun",
  color: "Warna",
  last_odometer_km: "Odometer (km)",
  sku: "SKU",
  unit: "Satuan",
  sell_price: "Harga Jual",
  cost_price: "Harga Modal",
  unit_price: "Harga Satuan",
  unit_cost: "Harga Modal Satuan",
  line_total: "Subtotal",
  min_stock: "Stok Minimum",
  stock_qty: "Stok",
  description: "Deskripsi",
  sort_order: "Urutan",
  type: "Jenis",
  status: "Status",
  void_reason: "Alasan Pembatalan",
  reason: "Alasan",
  voided_at: "Waktu Pembatalan",
  restocked_items_count: "Item Dikembalikan ke Stok",
  invoice_number: "Nomor Nota",
  receipt_number: "Nomor Penerimaan",
  reference_no: "Nomor Referensi",
  supplier_name: "Supplier",
  total_amount: "Total",
  subtotal: "Subtotal",
  discount_amount: "Diskon",
  tax_amount: "Pajak",
  rounding_adjustment: "Penyesuaian Pembulatan",
  paid_amount: "Uang Diterima",
  change_amount: "Kembalian",
  payment_method: "Metode Pembayaran",
  item_count: "Jumlah Item",
  items_count: "Jumlah Jenis Item",
  total_quantity: "Total Kuantitas",
  total_cost: "Total Biaya",
  workshop_name: "Nama Bengkel",
  workshop_address: "Alamat Bengkel",
  workshop_phone: "Nomor Telepon Bengkel",
  receipt_header: "Header Nota",
  receipt_footer: "Footer Nota",
  receipt_paper_size: "Ukuran Kertas Nota",
  tax_rate_percent: "Persentase Pajak",
  cash_rounding_enabled: "Pembulatan Tunai",
  cash_rounding_unit: "Satuan Pembulatan",
  cash_rounding_mode: "Mode Pembulatan",
  currency: "Mata Uang",
  modules: "Hak Akses Modul",
  items: "Daftar Item",
  sessions_revoked: "Sesi Diakhiri",
  kata_sandi_diubah: "Kata Sandi Diubah",
  changed_fields: "Field Berubah",
};

const MONEY_FIELDS = new Set([
  "sell_price",
  "cost_price",
  "price",
  "unit_price",
  "unit_cost",
  "line_total",
  "total_amount",
  "subtotal",
  "discount_amount",
  "tax_amount",
  "rounding_adjustment",
  "paid_amount",
  "change_amount",
  "total_cost",
  "cash_rounding_unit",
]);

const SKIPPED_FIELDS = new Set([
  "changed_fields",
  "before",
  "after",
  "id",
  "entity_id",
  "actor_id",
  "customer_id",
  "vehicle_id",
  "catalog_item_id",
  "role_id",
  "user_id",
  "transaction_id",
]);

const PERCENT_FIELDS = new Set(["tax_rate_percent"]);

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  cashier: "Kasir",
  kasir: "Kasir",
};

const STATUS_LABELS: Record<string, string> = {
  completed: "Lunas",
  voided: "Dibatalkan",
  active: "Aktif",
  inactive: "Nonaktif",
  pending: "Menunggu",
};

const TYPE_LABELS: Record<string, string> = {
  service: "Jasa",
  part: "Sparepart",
  both: "Jasa & Sparepart",
};

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  card: "Kartu",
};

const ROUNDING_MODE_LABELS: Record<string, string> = {
  nearest: "Terdekat",
  down: "Ke Bawah",
  up: "Ke Atas",
};

type JsonObject = Record<string, unknown>;

export interface AuditComparisonRow {
  key: string;
  label: string;
  before: string;
  after: string;
}

export interface AuditDetailRow {
  key: string;
  label: string;
  value: string;
}

export interface AuditDetailContent {
  changes: AuditComparisonRow[];
  details: AuditDetailRow[];
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key);
}

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

function humanizeCode(value: string): string {
  const words = value
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (words.length === 0) return "—";
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(" ");
}

export function auditModuleLabel(module: string | null | undefined, options?: ReadonlyArray<{ value: string; label: string }>): string {
  if (!module) return "Lainnya";
  const fromOptions = options?.find((item) => item.value === module)?.label;
  if (fromOptions) return fromOptions;
  if (MODULE_LABELS[module]) return MODULE_LABELS[module];
  const mapped = ENTITY_TYPE_TO_MODULE[module];
  if (mapped) return MODULE_LABELS[mapped];
  return humanizeCode(module);
}

export function auditActionLabel(
  entry: Pick<AuditLogItem, "action" | "metadata"> | string,
  metadata?: Record<string, unknown>,
): string {
  const action = typeof entry === "string" ? entry : entry.action;
  const meta = typeof entry === "string" ? metadata ?? {} : entry.metadata ?? {};
  if (action === "catalog_item.update") {
    const changed = Array.isArray(meta.changed_fields) ? meta.changed_fields : [];
    if (changed.includes("sell_price")) return "Mengubah Harga";
    if (changed.includes("cost_price")) return "Mengubah Harga Modal";
  }
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const tail = action.split(".").pop() ?? action;
  return tail.trim().length > 0 ? humanizeCode(tail) : "Aktivitas";
}

function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? humanizeCode(key);
}

function formatRoleValue(value: unknown): string {
  if (typeof value !== "string") return formatValue(value);
  const key = value.trim().toLowerCase();
  if (ROLE_LABELS[key]) return ROLE_LABELS[key];
  return humanizeCode(value);
}

function formatModulesList(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const parts = value
    .filter(isPlainObject)
    .map((item) => {
      const moduleKey = typeof item.module === "string" ? item.module : "";
      const allowed = Object.keys(PERMISSION_ACTION_LABELS)
        .filter((action) => item[action] === true)
        .map((action) => PERMISSION_ACTION_LABELS[action] ?? action);
      if (!moduleKey) return null;
      return `${auditModuleLabel(moduleKey)}: ${allowed.length > 0 ? allowed.join(", ") : "Tidak Ada Akses"}`;
    })
    .filter((item): item is string => Boolean(item));
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function formatItemsList(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const parts = value
    .filter(isPlainObject)
    .map((item) => {
      const name =
        typeof item.item_name === "string"
          ? item.item_name
          : typeof item.name === "string"
            ? item.name
            : null;
      if (!name) return null;
      const after = item.stock_after ?? item.stock_qty;
      const before = item.stock_before;
      if (before !== undefined && after !== undefined) {
        return `${name} (${formatNumber(Number(before))} → ${formatNumber(Number(after))})`;
      }
      if (after !== undefined) return `${name} (${formatNumber(Number(after))})`;
      return name;
    })
    .filter((item): item is string => Boolean(item));
  return parts.length > 0 ? parts.join(", ") : "—";
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "number") return Number.isFinite(value) ? formatNumber(value) : "—";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "—";
    if (isUuid(trimmed)) return "—";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) return formatDateTime(trimmed);
    return trimmed;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => formatValue(item))
      .filter((item) => item !== "—")
      .join(", ") || "—";
  }
  return "—";
}

function formatFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (PERCENT_FIELDS.has(key)) {
    const numeric = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(numeric)) return `${formatNumber(numeric)}%`;
    return formatValue(value);
  }
  if (MONEY_FIELDS.has(key)) {
    const numeric = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(numeric)) return formatCurrency(numeric);
    return formatValue(value);
  }
  if (key === "role_code" || key === "role" || key === "role_name") {
    return formatRoleValue(value);
  }
  if (key === "status") {
    if (typeof value === "string" && STATUS_LABELS[value]) return STATUS_LABELS[value];
    return formatValue(value);
  }
  if (key === "is_active" || key === "cash_rounding_enabled") {
    if (typeof value === "boolean") return value ? "Aktif" : "Nonaktif";
    if (typeof value === "string" && STATUS_LABELS[value]) return STATUS_LABELS[value];
    return formatValue(value);
  }
  if (key === "kata_sandi_diubah") {
    if (typeof value === "boolean") return value ? "Ya" : "Tidak";
    return formatValue(value);
  }
  if (key === "type") {
    if (typeof value === "string" && TYPE_LABELS[value]) return TYPE_LABELS[value];
    return formatValue(value);
  }
  if (key === "payment_method") {
    if (typeof value === "string" && PAYMENT_LABELS[value]) return PAYMENT_LABELS[value];
    return formatValue(value);
  }
  if (key === "cash_rounding_mode") {
    if (typeof value === "string" && ROUNDING_MODE_LABELS[value]) return ROUNDING_MODE_LABELS[value];
    return formatValue(value);
  }
  if (key === "receipt_paper_size") {
    if (typeof value === "string" && /^\d+mm$/.test(value)) return `${value.replace("mm", "")} mm`;
    return formatValue(value);
  }
  if (key === "modules") {
    return formatModulesList(value) ?? formatValue(value);
  }
  if (key === "items") {
    return formatItemsList(value) ?? "—";
  }
  if (key === "voided_at" && typeof value === "string") return formatDateTime(value);
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item === "string")) {
      return value.map((item) => fieldLabel(String(item))).join(", ");
    }
    if (value.every((item) => typeof item === "number" || typeof item === "string")) {
      return value.map((item) => formatValue(item)).join(", ");
    }
    return formatValue(value);
  }
  if (isPlainObject(value)) {
    return formatItemsList([value]) ?? formatModulesList([value]) ?? "—";
  }
  return formatValue(value);
}

function permissionSummary(item: JsonObject): string {
  const actions = Object.keys(PERMISSION_ACTION_LABELS)
    .filter((action) => item[action] === true)
    .map((action) => PERMISSION_ACTION_LABELS[action] ?? action);
  return actions.length > 0 ? actions.join(", ") : "Tidak Ada Akses";
}

function buildItemsComparison(before: unknown, after: unknown): AuditComparisonRow[] {
  if (!Array.isArray(before) || !Array.isArray(after)) return [];
  const beforeMap = new Map<string, JsonObject>();
  for (const item of before.filter(isPlainObject)) {
    const id = typeof item.catalog_item_id === "string" ? item.catalog_item_id : String(item.name ?? "");
    if (id) beforeMap.set(id, item);
  }
  const rows: AuditComparisonRow[] = [];
  for (const item of after.filter(isPlainObject)) {
    const id = typeof item.catalog_item_id === "string" ? item.catalog_item_id : String(item.name ?? "");
    const beforeItem = beforeMap.get(id);
    const name =
      typeof item.name === "string"
        ? item.name
        : typeof beforeItem?.name === "string"
          ? beforeItem.name
          : "Item";
    const pairs: Array<[string, string, string]> = [
      ["stock_qty", "Stok", "stock_qty"],
      ["cost_price", "Harga Modal", "cost_price"],
    ];
    for (const [field, labelPrefix, fieldKey] of pairs) {
      const beforeValue = beforeItem?.[field];
      const afterValue = item[field];
      if (beforeValue === afterValue) continue;
      if (beforeValue === undefined && afterValue === undefined) continue;
      rows.push({
        key: `items-${id}-${fieldKey}`,
        label: `${labelPrefix} ${name}`,
        before: formatFieldValue(fieldKey, beforeValue),
        after: formatFieldValue(fieldKey, afterValue),
      });
    }
  }
  return rows;
}

function buildModulesComparison(before: unknown, after: unknown): AuditComparisonRow[] {
  if (!Array.isArray(before) || !Array.isArray(after)) return [];
  const beforeMap = new Map<string, JsonObject>();
  for (const item of before.filter(isPlainObject)) {
    if (typeof item.module === "string") beforeMap.set(item.module, item);
  }
  const rows: AuditComparisonRow[] = [];
  const seen = new Set<string>();
  for (const item of after.filter(isPlainObject)) {
    if (typeof item.module !== "string") continue;
    const moduleKey = item.module;
    if (seen.has(moduleKey)) continue;
    seen.add(moduleKey);
    const beforePass = beforeMap.get(moduleKey);
    const beforeSummary = beforePass ? permissionSummary(beforePass) : "Tidak Ada Akses";
    const afterSummary = permissionSummary(item);
    if (beforeSummary === afterSummary) continue;
    rows.push({
      key: `modules-${moduleKey}`,
      label: auditModuleLabel(moduleKey),
      before: beforeSummary,
      after: afterSummary,
    });
  }
  return rows;
}

function buildComparison(metadata: JsonObject): AuditComparisonRow[] {
  const before = isPlainObject(metadata.before) ? metadata.before : null;
  const after = isPlainObject(metadata.after) ? metadata.after : null;
  if (!before && !after) return [];

  const changedFields = Array.isArray(metadata.changed_fields)
    ? metadata.changed_fields.filter((item): item is string => typeof item === "string")
    : [];

  const rows: AuditComparisonRow[] = [];
  const seenKeys = new Set<string>();

  const addRow = (key: string, label: string, beforeValue: unknown, afterValue: unknown) => {
    if (seenKeys.has(key) || isSensitiveKey(key) || SKIPPED_FIELDS.has(key)) return;
    if (key.endsWith("_id")) return;
    const beforeText = formatFieldValue(key, beforeValue);
    const afterText = formatFieldValue(key, afterValue);
    if (beforeText === afterText && JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return;
    seenKeys.add(key);
    rows.push({ key: `change-${key}`, label, before: beforeText, after: afterText });
  };

  if (before && after) {
    for (const [field, value] of Object.entries({ items: after.items }).filter(([, v]) => v !== undefined)) {
      if (field === "items") {
        const special = buildItemsComparison(before.items, value);
        for (const row of special) {
          if (seenKeys.has(row.key)) continue;
          seenKeys.add(row.key);
          rows.push(row);
        }
      }
    }
    for (const [field, value] of Object.entries({ modules: after.modules }).filter(([, v]) => v !== undefined)) {
      if (field === "modules") {
        const special = buildModulesComparison(before.modules, value);
        for (const row of special) {
          if (seenKeys.has(row.key)) continue;
          seenKeys.add(row.key);
          rows.push(row);
        }
      }
    }
  }

  const candidateKeys =
    changedFields.length > 0
      ? changedFields
      : Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]));

  for (const key of candidateKeys) {
    if (key === "items" || key === "modules") continue;
    if (isSensitiveKey(key) || SKIPPED_FIELDS.has(key) || key.endsWith("_id")) continue;
    const beforeValue = before ? before[key] : undefined;
    const afterValue = after ? after[key] : undefined;
    if (before && after && JSON.stringify(beforeValue) === JSON.stringify(afterValue)) continue;
    if (!before && afterValue === undefined) continue;
    if (!after && beforeValue === undefined) continue;
    const label = fieldLabel(key);
    addRow(key, label, beforeValue, afterValue);
  }

  return rows;
}

function buildDetails(metadata: JsonObject): AuditDetailRow[] {
  const comparisonKeys = new Set<string>();
  const before = isPlainObject(metadata.before) ? metadata.before : null;
  const after = isPlainObject(metadata.after) ? metadata.after : null;
  if (before) for (const key of Object.keys(before)) comparisonKeys.add(key);
  if (after) for (const key of Object.keys(after)) comparisonKeys.add(key);
  const changedFields = Array.isArray(metadata.changed_fields)
    ? metadata.changed_fields.filter((item): item is string => typeof item === "string")
    : [];
  for (const key of changedFields) comparisonKeys.add(key);

  const rows: AuditDetailRow[] = [];
  const seenLabels = new Set<string>();
  for (const [key, raw] of Object.entries(metadata)) {
    if (key === "changed_fields" || key === "before" || key === "after") continue;
    if (SKIPPED_FIELDS.has(key)) continue;
    if (isSensitiveKey(key)) continue;
    if (key.endsWith("_id")) continue;
    if (comparisonKeys.has(key) && key !== "modules" && key !== "items") continue;
    const label = fieldLabel(key);
    if (seenLabels.has(label)) continue;
    if (key === "modules" || key === "items") {
      const formatted = formatFieldValue(key, raw);
      if (formatted && formatted !== "—") {
        seenLabels.add(label);
        rows.push({ key: `detail-${key}`, label, value: formatted });
      }
      continue;
    }
    const formatted = formatFieldValue(key, raw);
    if (!formatted || formatted === "—") continue;
    seenLabels.add(label);
    rows.push({ key: `detail-${key}`, label, value: formatted });
  }
  return rows;
}

export function buildAuditDetail(log: Pick<AuditLogItem, "action" | "metadata">): AuditDetailContent {
  const metadata = isPlainObject(log.metadata) ? log.metadata : {};
  const changes = buildComparison(metadata);
  const details = buildDetails(metadata);
  return { changes, details };
}

export function sanitizeAuditMetadataForDisplay(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => sanitizeAuditMetadataForDisplay(item));
  if (isPlainObject(value)) {
    const result: JsonObject = {};
    for (const [key, raw] of Object.entries(value)) {
      if (isSensitiveKey(key)) continue;
      if (key === "changed_fields" && Array.isArray(raw)) {
        result[key] = raw.filter((item) => typeof item !== "string" || !isSensitiveKey(item));
        continue;
      }
      if (key.endsWith("_id") || key === "id") continue;
      result[key] = sanitizeAuditMetadataForDisplay(raw);
    }
    return result;
  }
  if (typeof value === "string" && (isUuid(value) || /^\$2[aby]\$|^\$argon2/.test(value))) {
    return "[DISAMARKAN]";
  }
  return value;
}
