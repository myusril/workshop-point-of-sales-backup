import type {
  Category,
  CategoryType,
  CatalogItemType,
  PaymentMethod,
  PermissionModuleKey,
  Role,
  Settings,
  TransactionStatus,
} from "./types";
import { emptyPermissionMatrix, fullPermissionMatrix } from "../auth/permissions";
import { formatPlate, normalizePlate, todayWib } from "../utils";

export const DEMO_TODAY = "2026-12-22";

export interface RoleRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_builtin: boolean;
  created_at: string;
  updated_at: string;
}

export interface RolePermissionRecord {
  role_id: string;
  module: PermissionModuleKey;
  view: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  module: string;
  summary: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_username: string | null;
  actor_role: string | null;
  actor_role_code: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface UserRecord {
  id: string;
  name: string;
  username: string;
  password: string;
  role: Role;
  role_id: string;
  is_active: boolean;
  last_login_at: string | null;
  notes: string | null;
}

export type CategoryRecord = Category;

export interface CatalogItemRecord {
  id: string;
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
}

export interface SupplierRecord {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockInReceiptRecord {
  id: string;
  receipt_number: string;
  supplier_id: string | null;
  supplier_name: string | null;
  reference_no: string | null;
  notes: string | null;
  total_cost: number;
  received_at: string;
  created_by: string;
  created_at: string;
}

export interface StockInItemRecord {
  id: string;
  receipt_id: string;
  catalog_item_id: string;
  quantity: number;
  unit_cost: number | null;
  line_total: number | null;
  previous_stock_qty: number;
  new_stock_qty: number;
  previous_cost_price: number | null;
  new_cost_price: number | null;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

export interface VehicleRecord {
  id: string;
  customer_id: string;
  plate_number: string;
  plate_normalized: string;
  brand: string;
  model: string;
  year: number | null;
  color: string | null;
  last_odometer_km: number | null;
  notes: string | null;
  is_active: boolean;
}

export interface TransactionItemRecord {
  id: string;
  catalog_item_id: string;
  item_type: CatalogItemType;
  item_name: string;
  item_unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  unit_cost: number | null;
  notes: string | null;
}

export interface TransactionRecord {
  id: string;
  invoice_number: string;
  transacted_at: string;
  customer_id: string | null;
  vehicle_id: string | null;
  odometer_km: number | null;
  status: TransactionStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  rounding_adjustment: number;
  paid_amount: number;
  change_amount: number;
  notes: string | null;
  void_reason: string | null;
  voided_at: string | null;
  voided_by: string | null;
  cashier_id: string;
  items: TransactionItemRecord[];
}

export interface Database {
  roles: RoleRecord[];
  rolePermissions: RolePermissionRecord[];
  users: UserRecord[];
  categories: CategoryRecord[];
  suppliers: SupplierRecord[];
  catalogItems: CatalogItemRecord[];
  stockInReceipts: StockInReceiptRecord[];
  stockInItems: StockInItemRecord[];
  customers: CustomerRecord[];
  vehicles: VehicleRecord[];
  transactions: TransactionRecord[];
  settings: Settings;
  auditLogs: AuditLogRecord[];
  idempotency: Map<string, { hash: string; transactionId: string }>;
  stockInIdempotency: Map<string, { hash: string; receiptId: string }>;
}

const roles: RoleRecord[] = [
  {
    id: "role-owner",
    code: "owner",
    name: "Owner",
    description: "Pemilik bengkel dengan akses penuh ke seluruh modul.",
    is_builtin: true,
    created_at: "2026-01-01T00:00:00+07:00",
    updated_at: "2026-01-01T00:00:00+07:00",
  },
  {
    id: "role-admin",
    code: "admin",
    name: "Admin",
    description: "Administrator bengkel dengan akses sesuai delegasi Owner.",
    is_builtin: true,
    created_at: "2026-01-01T00:00:01+07:00",
    updated_at: "2026-01-01T00:00:01+07:00",
  },
  {
    id: "role-cashier",
    code: "cashier",
    name: "Kasir",
    description: "Staf kasir untuk pelayanan pelanggan dan transaksi harian.",
    is_builtin: true,
    created_at: "2026-01-01T00:00:02+07:00",
    updated_at: "2026-01-01T00:00:02+07:00",
  },
];

function buildSeedRolePermissions(): RolePermissionRecord[] {
  const rows: RolePermissionRecord[] = [];
  const push = (roleId: string, moduleKey: PermissionModuleKey, value: boolean | Partial<Record<"view" | "create" | "update" | "delete", boolean>>) => {
    const full = typeof value === "boolean" ? { view: value, create: value, update: value, delete: value } : value;
    rows.push({
      role_id: roleId,
      module: moduleKey,
      view: full.view ?? false,
      create: full.create ?? false,
      update: full.update ?? false,
      delete: full.delete ?? false,
    });
  };

  const ownerMatrix = fullPermissionMatrix();
  const emptyMatrix = emptyPermissionMatrix();
  for (const moduleKey of Object.keys(ownerMatrix) as PermissionModuleKey[]) {
    push("role-owner", moduleKey, ownerMatrix[moduleKey]);
  }

  // Admin: seluruh modul penuh kecuali Hak Akses dan Log Aktivitas (default mati, diaktifkan Owner).
  for (const moduleKey of Object.keys(ownerMatrix) as PermissionModuleKey[]) {
    if (moduleKey === "access" || moduleKey === "audit_logs") {
      push("role-admin", moduleKey, { view: false, create: false, update: false, delete: false });
    } else {
      push("role-admin", moduleKey, ownerMatrix[moduleKey]);
    }
  }

  // Kasir: pelanggan, katalog (lihat), transaksi, dan pengaturan (lihat).
  for (const moduleKey of Object.keys(emptyMatrix) as PermissionModuleKey[]) {
    if (moduleKey === "customers") {
      push("role-cashier", moduleKey, { view: true, create: true, update: true, delete: false });
    } else if (moduleKey === "catalog") {
      push("role-cashier", moduleKey, { view: true, create: false, update: false, delete: false });
    } else if (moduleKey === "transactions") {
      push("role-cashier", moduleKey, { view: true, create: true, update: true, delete: true });
    } else if (moduleKey === "settings") {
      push("role-cashier", moduleKey, { view: true, create: false, update: false, delete: false });
    } else {
      push("role-cashier", moduleKey, emptyMatrix[moduleKey]);
    }
  }
  return rows;
}

const rolePermissions: RolePermissionRecord[] = buildSeedRolePermissions();

const users: UserRecord[] = [
  {
    id: "usr-owner",
    name: "Andi Wijaya",
    username: "andi.owner",
    password: "owner2026",
    role: "owner",
    role_id: "role-owner",
    is_active: true,
    last_login_at: "2026-12-22T14:10:00+07:00",
    notes: "Pemilik bengkel",
  },
  {
    id: "usr-kasir",
    name: "Rina Marlina",
    username: "rina.kasir",
    password: "kasir2026",
    role: "kasir",
    role_id: "role-cashier",
    is_active: true,
    last_login_at: "2026-12-22T14:32:00+07:00",
    notes: "Kasir shift pagi",
  },
  {
    id: "usr-kasir-2",
    name: "Dedi Kurniawan",
    username: "dedi.kasir",
    password: "kasir2026",
    role: "kasir",
    role_id: "role-cashier",
    is_active: false,
    last_login_at: "2026-12-18T09:02:00+07:00",
    notes: "Kasir shift sore",
  },
];

const categories: CategoryRecord[] = [
  { id: "cat-servis-rutin", name: "Servis Rutin", type: "service", sort_order: 1, is_active: true },
  { id: "cat-servis-rem", name: "Servis Rem", type: "service", sort_order: 2, is_active: true },
  { id: "cat-servis-mesin", name: "Servis Mesin", type: "service", sort_order: 3, is_active: true },
  { id: "cat-servis-ac", name: "Servis AC", type: "service", sort_order: 4, is_active: true },
  { id: "cat-oli", name: "Oli & Cairan", type: "part", sort_order: 5, is_active: true },
  { id: "cat-filter", name: "Filter", type: "part", sort_order: 6, is_active: true },
  { id: "cat-rem", name: "Rem & Kopling", type: "part", sort_order: 7, is_active: true },
  { id: "cat-kelistrikan", name: "Kelistrikan", type: "part", sort_order: 8, is_active: true },
];

const catalogItems: CatalogItemRecord[] = [
  {
    id: "svc-oli",
    category_id: "cat-servis-rutin",
    sku: "JSA-OLI",
    name: "Ganti Oli Mesin",
    type: "service",
    unit: "jasa",
    sell_price: 75000,
    cost_price: null,
    stock_qty: null,
    min_stock: null,
    description: "Jasa penggantian oli mesin, estimasi 20 menit.",
    is_active: true,
  },
  {
    id: "svc-rem",
    category_id: "cat-servis-rem",
    sku: "JSA-REM-DPN",
    name: "Servis Rem Depan",
    type: "service",
    unit: "jasa",
    sell_price: 120000,
    cost_price: null,
    stock_qty: null,
    min_stock: null,
    description: "Pemeriksaan dan servis rem depan, estimasi 45 menit.",
    is_active: true,
  },
  {
    id: "svc-tuneup",
    category_id: "cat-servis-mesin",
    sku: "JSA-TUNEUP",
    name: "Tune Up Mesin",
    type: "service",
    unit: "jasa",
    sell_price: 250000,
    cost_price: null,
    stock_qty: null,
    min_stock: null,
    description: "Tune up mesin lengkap, estimasi 90 menit.",
    is_active: true,
  },
  {
    id: "svc-kopling",
    category_id: "cat-servis-mesin",
    sku: "JSA-KOPLING",
    name: "Ganti Kampas Kopling",
    type: "service",
    unit: "jasa",
    sell_price: 150000,
    cost_price: null,
    stock_qty: null,
    min_stock: null,
    description: "Jasa penggantian kampas kopling, estimasi 120 menit.",
    is_active: true,
  },
  {
    id: "svc-ac",
    category_id: "cat-servis-ac",
    sku: "JSA-AC",
    name: "Servis AC Mobil",
    type: "service",
    unit: "jasa",
    sell_price: 200000,
    cost_price: null,
    stock_qty: null,
    min_stock: null,
    description: "Servis AC dan pengisian freon, estimasi 60 menit.",
    is_active: false,
  },
  {
    id: "part-filter-oli",
    category_id: "cat-filter",
    sku: "FLT-OLI-OEM",
    name: "Filter Oli",
    type: "part",
    unit: "pcs",
    sell_price: 35000,
    cost_price: 22000,
    stock_qty: 24,
    min_stock: 5,
    description: "Filter oli OEM.",
    is_active: true,
  },
  {
    id: "part-oli",
    category_id: "cat-oli",
    sku: "OLI-10W40-1L",
    name: "Oli Mesin 10W-40 1L",
    type: "part",
    unit: "liter",
    sell_price: 65000,
    cost_price: 48000,
    stock_qty: 18,
    min_stock: 6,
    description: "Oli mesin sintetik 10W-40 kemasan 1 liter.",
    is_active: true,
  },
  {
    id: "part-kampas",
    category_id: "cat-rem",
    sku: "KMP-REM-DPN",
    name: "Kampas Rem Depan",
    type: "part",
    unit: "pcs",
    sell_price: 145000,
    cost_price: 98000,
    stock_qty: 5,
    min_stock: 5,
    description: "Kampas rem depan OEM. Stok saat ini 5 (sama dengan ambang menipis ≤ 5).",
    is_active: true,
  },
  {
    id: "part-busi",
    category_id: "cat-kelistrikan",
    sku: "BUSI-IRD",
    name: "Busi Iridium",
    type: "part",
    unit: "pcs",
    sell_price: 85000,
    cost_price: 52000,
    stock_qty: 4,
    min_stock: 5,
    description: "Busi iridium.",
    is_active: true,
  },
  {
    id: "part-aki",
    category_id: "cat-kelistrikan",
    sku: "AKI-12V-45",
    name: "Aki 12V 45Ah",
    type: "part",
    unit: "pcs",
    sell_price: 620000,
    cost_price: 510000,
    stock_qty: 3,
    min_stock: 5,
    description: "Aki basah 12V 45Ah.",
    is_active: true,
  },
  {
    id: "part-filter-udara",
    category_id: "cat-filter",
    sku: "FLT-UDR-OEM",
    name: "Filter Udara",
    type: "part",
    unit: "pcs",
    sell_price: 55000,
    cost_price: null,
    stock_qty: 0,
    min_stock: null,
    description: "Filter udara OEM tanpa data harga modal.",
    is_active: true,
  },
];

const suppliers: SupplierRecord[] = [
  {
    id: "sup-sumber",
    name: "PT Sumber Sparepart",
    phone: "021-5551234",
    address: "Jl. Industri Raya No. 8, Jakarta",
    notes: "Pengiriman rutin setiap Selasa",
    is_active: true,
    created_at: "2026-11-02T09:00:00+07:00",
    updated_at: "2026-11-02T09:00:00+07:00",
  },
  {
    id: "sup-jaya",
    name: "CV Jaya Motor",
    phone: "022-7788990",
    address: "Jl. Otomotif No. 21, Bandung",
    notes: "Langganan busi & kampas rem",
    is_active: true,
    created_at: "2026-11-10T10:30:00+07:00",
    updated_at: "2026-11-10T10:30:00+07:00",
  },
  {
    id: "sup-sinar",
    name: "UD Sinar Jaya",
    phone: "031-4455667",
    address: "Jl. Pergudangan Blok C-4, Surabaya",
    notes: "Sudah tidak aktif melayani restok",
    is_active: false,
    created_at: "2026-10-15T08:15:00+07:00",
    updated_at: "2026-12-01T11:00:00+07:00",
  },
  {
    id: "sup-karya",
    name: "UD Karya Abadi",
    phone: "0274-556677",
    address: "Jl. Malioboro No. 45, Yogyakarta",
    notes: null,
    is_active: true,
    created_at: "2026-12-05T13:20:00+07:00",
    updated_at: "2026-12-05T13:20:00+07:00",
  },
];

const stockInReceipts: StockInReceiptRecord[] = [
  {
    id: "sinr-0004",
    receipt_number: "SIN-20261218-0001",
    supplier_id: "sup-sumber",
    supplier_name: "PT Sumber Sparepart",
    reference_no: "SJ-2026-1101",
    notes: "Restok rutin oli mesin & filter oli.",
    total_cost: 664_000,
    received_at: "2026-12-18T09:00:00+07:00",
    created_by: "usr-owner",
    created_at: "2026-12-18T09:00:05+07:00",
  },
  {
    id: "sinr-0003",
    receipt_number: "SIN-20261215-0001",
    supplier_id: "sup-sumber",
    supplier_name: "PT Sumber Sparepart",
    reference_no: "SJ-2026-1102",
    notes: "Restok filter oli.",
    total_cost: 440_000,
    received_at: "2026-12-15T10:15:00+07:00",
    created_by: "usr-owner",
    created_at: "2026-12-15T10:15:05+07:00",
  },
  {
    id: "sinr-0002",
    receipt_number: "SIN-20261211-0001",
    supplier_id: "sup-jaya",
    supplier_name: "CV Jaya Motor",
    reference_no: "SJ-2026-1088",
    notes: "Restok busi iridium.",
    total_cost: 416_000,
    received_at: "2026-12-11T13:40:00+07:00",
    created_by: "usr-owner",
    created_at: "2026-12-11T13:40:05+07:00",
  },
  {
    id: "sinr-0001",
    receipt_number: "SIN-20261206-0001",
    supplier_id: "sup-jaya",
    supplier_name: "CV Jaya Motor",
    reference_no: "SJ-2026-1075",
    notes: "Restok kampas rem depan.",
    total_cost: 588_000,
    received_at: "2026-12-06T08:30:00+07:00",
    created_by: "usr-owner",
    created_at: "2026-12-06T08:30:05+07:00",
  },
];

const stockInItems: StockInItemRecord[] = [
  {
    id: "sini-0007",
    receipt_id: "sinr-0004",
    catalog_item_id: "part-oli",
    quantity: 12,
    unit_cost: 48_000,
    line_total: 576_000,
    previous_stock_qty: 6,
    new_stock_qty: 18,
    previous_cost_price: 48_000,
    new_cost_price: 48_000,
  },
  {
    id: "sini-0006",
    receipt_id: "sinr-0004",
    catalog_item_id: "part-filter-oli",
    quantity: 4,
    unit_cost: 22_000,
    line_total: 88_000,
    previous_stock_qty: 20,
    new_stock_qty: 24,
    previous_cost_price: 22_000,
    new_cost_price: 22_000,
  },
  {
    id: "sini-0005",
    receipt_id: "sinr-0003",
    catalog_item_id: "part-filter-oli",
    quantity: 20,
    unit_cost: 22_000,
    line_total: 440_000,
    previous_stock_qty: 0,
    new_stock_qty: 20,
    previous_cost_price: null,
    new_cost_price: 22_000,
  },
  {
    id: "sini-0004",
    receipt_id: "sinr-0002",
    catalog_item_id: "part-busi",
    quantity: 8,
    unit_cost: 52_000,
    line_total: 416_000,
    previous_stock_qty: 0,
    new_stock_qty: 8,
    previous_cost_price: null,
    new_cost_price: 52_000,
  },
  {
    id: "sini-0003",
    receipt_id: "sinr-0001",
    catalog_item_id: "part-kampas",
    quantity: 6,
    unit_cost: 98_000,
    line_total: 588_000,
    previous_stock_qty: 0,
    new_stock_qty: 6,
    previous_cost_price: null,
    new_cost_price: 98_000,
  },
];

const customers: CustomerRecord[] = [
  { id: "cust-budi", name: "Budi Santoso", phone: "0812-3456-7890", notes: "Pelanggan tetap", is_active: true, created_at: "2025-02-04T09:00:00+07:00" },
  { id: "cust-siti", name: "Siti Rahma", phone: "0857-1122-3344", notes: null, is_active: true, created_at: "2025-06-11T10:00:00+07:00" },
  { id: "cust-agus", name: "Agus Pratama", phone: "0813-9988-7766", notes: "Sering servis AC", is_active: true, created_at: "2025-08-20T11:00:00+07:00" },
  { id: "cust-dewi", name: "Dewi Lestari", phone: "0821-2233-4455", notes: null, is_active: true, created_at: "2025-10-02T09:30:00+07:00" },
  { id: "cust-rudi", name: "Rudi Hartono", phone: "0819-7766-5544", notes: null, is_active: true, created_at: "2025-11-18T14:00:00+07:00" },
  { id: "cust-hendra", name: "Hendra Wijaya", phone: "0812-1010-2020", notes: null, is_active: true, created_at: "2025-12-01T09:00:00+07:00" },
  { id: "cust-maya", name: "Maya Sari", phone: "0856-3030-4040", notes: null, is_active: true, created_at: "2026-01-12T10:00:00+07:00" },
  { id: "cust-fajar", name: "Fajar Nugroho", phone: "0815-5050-6060", notes: null, is_active: true, created_at: "2026-02-09T11:00:00+07:00" },
  { id: "cust-lina", name: "Lina Kusuma", phone: "0817-7070-8080", notes: null, is_active: true, created_at: "2026-03-17T13:00:00+07:00" },
  { id: "cust-bayu", name: "Bayu Saputra", phone: "0818-9090-1111", notes: null, is_active: true, created_at: "2026-05-05T09:00:00+07:00" },
  { id: "cust-nia", name: "Nia Permata", phone: "0822-1212-1313", notes: null, is_active: true, created_at: "2026-07-21T14:00:00+07:00" },
  { id: "cust-slamet", name: "Slamet Riyadi", phone: "0811-1414-1515", notes: null, is_active: true, created_at: "2026-09-14T08:00:00+07:00" },
];

function vehicle(
  id: string,
  customer_id: string,
  plate: string,
  brand: string,
  model: string,
  year: number | null,
  color: string | null,
  km: number | null,
  notes: string | null = null,
): VehicleRecord {
  return {
    id,
    customer_id,
    plate_number: formatPlate(plate),
    plate_normalized: normalizePlate(plate),
    brand,
    model,
    year,
    color,
    last_odometer_km: km,
    notes,
    is_active: true,
  };
}

const vehicles: VehicleRecord[] = [
  vehicle("veh-budi-avanza", "cust-budi", "B 1234 KJT", "Toyota", "Avanza", 2019, "Silver", 68400, "Ganti oli tiap 5.000 km"),
  vehicle("veh-budi-beat", "cust-budi", "D 5678 AB", "Honda", "Beat", 2021, "Hitam", 21150),
  vehicle("veh-siti-brio", "cust-siti", "D 8890 XYZ", "Honda", "Brio", 2020, "Merah", 42300),
  vehicle("veh-agus-xpander", "cust-agus", "B 4521 FGH", "Mitsubishi", "Xpander", 2022, "Abu-abu", 55200),
  vehicle("veh-agus-vario", "cust-agus", "B 7788 HIJ", "Honda", "Vario", 2022, "Hitam", 19800),
  vehicle("veh-dewi-nmax", "cust-dewi", "B 7766 TYU", "Yamaha", "NMAX", 2023, "Putih", 12400),
  vehicle("veh-rudi-fortuner", "cust-rudi", "F 2109 KL", "Toyota", "Fortuner", 2018, "Hitam", 96500),
  vehicle("veh-rudi-ignis", "cust-rudi", "B 2211 KLM", "Suzuki", "Ignis", 2020, "Oranye", 38700),
  vehicle("veh-hendra-civic", "cust-hendra", "B 9012 MNO", "Honda", "Civic", 2020, "Putih", 41000),
  vehicle("veh-maya-ertiga", "cust-maya", "B 3344 PQR", "Suzuki", "Ertiga", 2021, "Silver", 33500),
  vehicle("veh-fajar-terios", "cust-fajar", "D 1122 STU", "Daihatsu", "Terios", 2019, "Hitam", 58900),
  vehicle("veh-lina-hrv", "cust-lina", "B 5566 VWX", "Honda", "HR-V", 2022, "Merah", 27600),
  vehicle("veh-bayu-pajero", "cust-bayu", "B 8899 YZA", "Mitsubishi", "Pajero Sport", 2017, "Hitam", 112000),
  vehicle("veh-nia-xtrail", "cust-nia", "D 4455 BCD", "Nissan", "X-Trail", 2021, "Silver", 30400),
  vehicle("veh-slamet-innova", "cust-slamet", "B 6677 EFG", "Toyota", "Innova", 2016, "Hitam", 134500),
];

interface SeedTrxItem {
  itemId: string;
  quantity: number;
  notes?: string;
}

interface SeedTrx {
  seq: number;
  time: string;
  customerId: string;
  vehicleId: string;
  odometer: number;
  method: PaymentMethod;
  paid: number;
  notes: string;
  items: SeedTrxItem[];
  voided?: { reason: string; at: string };
}

const seedTransactions: SeedTrx[] = [
  { seq: 1, time: "07:05", customerId: "cust-slamet", vehicleId: "veh-slamet-innova", odometer: 134500, method: "cash", paid: 80000, notes: "Ganti oli mesin rutin.", items: [{ itemId: "svc-oli", quantity: 1 }] },
  { seq: 2, time: "07:15", customerId: "cust-nia", vehicleId: "veh-nia-xtrail", odometer: 30400, method: "qris", paid: 65000, notes: "Beli oli mesin 1 liter.", items: [{ itemId: "part-oli", quantity: 1 }] },
  { seq: 3, time: "07:25", customerId: "cust-bayu", vehicleId: "veh-bayu-pajero", odometer: 112000, method: "cash", paid: 55000, notes: "Ganti filter udara.", items: [{ itemId: "part-filter-udara", quantity: 1 }] },
  { seq: 4, time: "07:35", customerId: "cust-lina", vehicleId: "veh-lina-hrv", odometer: 27600, method: "transfer", paid: 55000, notes: "Ganti filter udara.", items: [{ itemId: "part-filter-udara", quantity: 1 }] },
  { seq: 5, time: "07:45", customerId: "cust-fajar", vehicleId: "veh-fajar-terios", odometer: 58900, method: "cash", paid: 35000, notes: "Ganti filter oli.", items: [{ itemId: "part-filter-oli", quantity: 1 }] },
  { seq: 6, time: "07:50", customerId: "cust-budi", vehicleId: "veh-budi-beat", odometer: 21150, method: "cash", paid: 200000, notes: "Ganti oli mesin + busi iridium.", items: [{ itemId: "part-busi", quantity: 1 }, { itemId: "svc-oli", quantity: 1 }] },
  { seq: 7, time: "07:55", customerId: "cust-maya", vehicleId: "veh-maya-ertiga", odometer: 33500, method: "qris", paid: 35000, notes: "Ganti filter oli.", items: [{ itemId: "part-filter-oli", quantity: 1 }] },
  { seq: 8, time: "08:05", customerId: "cust-hendra", vehicleId: "veh-hendra-civic", odometer: 41000, method: "cash", paid: 50000, notes: "Ganti filter oli.", items: [{ itemId: "part-filter-oli", quantity: 1 }] },
  {
    seq: 9,
    time: "08:40",
    customerId: "cust-siti",
    vehicleId: "veh-siti-brio",
    odometer: 42300,
    method: "cash",
    paid: 100000,
    notes: "Ganti oli mesin.",
    items: [{ itemId: "svc-oli", quantity: 1 }],
    voided: { reason: "Salah pilih pelanggan, transaksi dibuat ulang.", at: "2026-12-22T08:45:00+07:00" },
  },
  { seq: 10, time: "09:15", customerId: "cust-rudi", vehicleId: "veh-rudi-fortuner", odometer: 96500, method: "card", paid: 620000, notes: "Ganti aki 12V 45Ah.", items: [{ itemId: "part-aki", quantity: 1 }] },
  { seq: 11, time: "10:20", customerId: "cust-dewi", vehicleId: "veh-dewi-nmax", odometer: 12400, method: "transfer", paid: 310000, notes: "Ganti oli & busi.", items: [{ itemId: "svc-kopling", quantity: 1 }, { itemId: "part-busi", quantity: 1 }, { itemId: "svc-oli", quantity: 1 }] },
  { seq: 12, time: "11:48", customerId: "cust-agus", vehicleId: "veh-agus-xpander", odometer: 55200, method: "cash", paid: 1250000, notes: "Servis AC + ganti aki, tune up mesin.", items: [{ itemId: "svc-ac", quantity: 1 }, { itemId: "part-aki", quantity: 1 }, { itemId: "svc-tuneup", quantity: 1 }, { itemId: "svc-rem", quantity: 1 }, { itemId: "part-filter-udara", quantity: 1 }] },
  { seq: 13, time: "13:10", customerId: "cust-siti", vehicleId: "veh-siti-brio", odometer: 42300, method: "qris", paid: 420000, notes: "Tune up mesin, ganti busi.", items: [{ itemId: "svc-tuneup", quantity: 1 }, { itemId: "part-busi", quantity: 2 }] },
  { seq: 14, time: "14:32", customerId: "cust-budi", vehicleId: "veh-budi-avanza", odometer: 68400, method: "cash", paid: 300000, notes: "Ganti oli mesin + servis ringan, cek rem depan.", items: [{ itemId: "svc-oli", quantity: 1 }, { itemId: "part-oli", quantity: 2 }, { itemId: "part-filter-oli", quantity: 1 }, { itemId: "part-filter-udara", quantity: 1 }] },
  { seq: 15, time: "15:05", customerId: "cust-agus", vehicleId: "veh-agus-vario", odometer: 19800, method: "cash", paid: 100000, notes: "Ganti busi iridium.", items: [{ itemId: "part-busi", quantity: 1 }] },
];

function invoiceNumber(dateKey: string, seq: number): string {
  return `INV-${dateKey.replace(/-/g, "")}-${String(seq).padStart(4, "0")}`;
}

function buildTransactions(): TransactionRecord[] {
  const itemById = new Map(catalogItems.map((item) => [item.id, item]));
  return seedTransactions.map((seed) => {
    const transactedAt = `2026-12-22T${seed.time}:00+07:00`;
    const items: TransactionItemRecord[] = seed.items.map((line, index) => {
      const item = itemById.get(line.itemId);
      if (!item) throw new Error(`Item seed tidak ditemukan: ${line.itemId}`);
      return {
        id: `txi-${seed.seq}-${index + 1}`,
        catalog_item_id: item.id,
        item_type: item.type,
        item_name: item.name,
        item_unit: item.unit,
        quantity: line.quantity,
        unit_price: item.sell_price,
        line_total: item.sell_price * line.quantity,
        unit_cost: item.cost_price,
        notes: line.notes ?? null,
      };
    });
    const subtotal = items.reduce((sum, line) => sum + line.line_total, 0);
    const voided = Boolean(seed.voided);
    return {
      id: `trx-${String(seed.seq).padStart(4, "0")}`,
      invoice_number: invoiceNumber("2026-12-22", seed.seq),
      transacted_at: transactedAt,
      customer_id: seed.customerId,
      vehicle_id: seed.vehicleId,
      odometer_km: seed.odometer,
      status: voided ? "voided" : "completed",
      payment_method: seed.method,
      subtotal,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: subtotal,
      rounding_adjustment: 0,
      paid_amount: voided ? seed.paid : seed.paid,
      change_amount: seed.method === "cash" ? seed.paid - subtotal : 0,
      notes: seed.notes,
      void_reason: seed.voided?.reason ?? null,
      voided_at: seed.voided?.at ?? null,
      voided_by: voided ? "usr-owner" : null,
      cashier_id: "usr-kasir",
      items,
    };
  });
}


const auditLogs: AuditLogRecord[] = [
  {
    id: "aud-0001",
    action: "transaction.void",
    entity_type: "transaction",
    entity_id: "trx-0009",
    module: "transactions",
    summary: "Transaksi INV-20261222-0009 Dibatalkan. Alasan: Salah pilih pelanggan, transaksi dibuat ulang.",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      invoice_number: "INV-20261222-0009",
      void_reason: "Salah pilih pelanggan, transaksi dibuat ulang.",
      restocked_items_count: 1,
      before: { status: "completed", void_reason: null, voided_at: null },
      after: {
        status: "voided",
        void_reason: "Salah pilih pelanggan, transaksi dibuat ulang.",
        voided_at: "2026-12-22T08:45:00+07:00",
        restocked_items_count: 1,
      },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T16:20:12+07:00",
  },
  {
    id: "aud-0002",
    action: "catalog_item.update",
    entity_type: "catalog_item",
    entity_id: "part-oli",
    module: "catalog",
    summary: "Mengubah harga Oli Mesin 5W-30 dari Rp 85.000 menjadi Rp 92.000",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      name: "Oli Mesin 5W-30",
      sku: "SP-OLI-5W30",
      changed_fields: ["sell_price"],
      before: {
        name: "Oli Mesin 5W-30",
        sku: "SP-OLI-5W30",
        unit: "liter",
        sell_price: 85000,
        cost_price: 55000,
        min_stock: 5,
        is_active: true,
      },
      after: {
        name: "Oli Mesin 5W-30",
        sku: "SP-OLI-5W30",
        unit: "liter",
        sell_price: 92000,
        cost_price: 55000,
        min_stock: 5,
        is_active: true,
      },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T16:12:44+07:00",
  },
  {
    id: "aud-0003",
    action: "settings.update",
    entity_type: "settings",
    entity_id: "default",
    module: "settings",
    summary: "Mengubah pengaturan bengkel: persentase pajak dari 0% menjadi 10%",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      changed_fields: ["tax_rate_percent", "receipt_footer"],
      before: {
        tax_rate_percent: 0,
        receipt_footer: "Terima kasih atas kepercayaan Anda.",
      },
      after: {
        tax_rate_percent: 10,
        receipt_footer: "Terima kasih atas kepercayaan Anda. Garansi jasa 7 hari.",
      },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T15:48:20+07:00",
  },
  {
    id: "aud-0004",
    action: "user.create",
    entity_type: "user",
    entity_id: "usr-new-1",
    module: "users",
    summary: "Menambahkan pengguna Budi Santoso (budi.kasir) dengan peran Kasir",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      name: "Budi Santoso",
      username: "budi.kasir",
      role_name: "Kasir",
      role_code: "cashier",
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T15:30:08+07:00",
  },
  {
    id: "aud-0005",
    action: "role.permissions.update",
    entity_type: "role",
    entity_id: "role-admin",
    module: "roles",
    summary: "Mengubah hak akses peran Admin (2 modul)",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      role_code: "admin",
      role_name: "Admin",
      modules: [
        { module: "audit_logs", view: true, create: false, update: false, delete: false },
        { module: "reports", view: true, create: false, update: true, delete: false },
      ],
      before: {
        modules: [
          { module: "audit_logs", view: false, create: false, update: false, delete: false },
          { module: "reports", view: true, create: false, update: false, delete: false },
        ],
      },
      after: {
        modules: [
          { module: "audit_logs", view: true, create: false, update: false, delete: false },
          { module: "reports", view: true, create: false, update: true, delete: false },
        ],
      },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T15:12:51+07:00",
  },
  {
    id: "aud-0006",
    action: "customer.update",
    entity_type: "customer",
    entity_id: "cust-budi",
    module: "customers",
    summary: "Mengubah data pelanggan Budi Santoso: nomor telepon dari 0812-1111-2222 menjadi 0812-9999-0000",
    actor_id: "usr-kasir",
    actor_name: "Rina Marlina",
    actor_username: "rina.kasir",
    actor_role: "Kasir",
    actor_role_code: "cashier",
    metadata: {
      name: "Budi Santoso",
      changed_fields: ["phone"],
      before: { name: "Budi Santoso", phone: "0812-1111-2222", notes: null, is_active: true },
      after: { name: "Budi Santoso", phone: "0812-9999-0000", notes: null, is_active: true },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T14:56:02+07:00",
  },
  {
    id: "aud-0007",
    action: "stock_in.create",
    entity_type: "stock_in_receipt",
    entity_id: "sin-0002",
    module: "stock_in",
    summary: "Mencatat stok masuk SB-20261222-0002 (2 item, Rp 1.250.000)",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      receipt_number: "SB-20261222-0002",
      items_count: 2,
      total_quantity: 8,
      total_cost: 1250000,
      before: {
        items: [
          { catalog_item_id: "part-oli", name: "Oli Mesin 5W-30", stock_qty: 12, cost_price: 55000 },
          { catalog_item_id: "part-filter-oli", name: "Filter Oli", stock_qty: 20, cost_price: 18000 },
        ],
      },
      after: {
        items: [
          { catalog_item_id: "part-oli", name: "Oli Mesin 5W-30", stock_qty: 18, cost_price: 58000 },
          { catalog_item_id: "part-filter-oli", name: "Filter Oli", stock_qty: 22, cost_price: 18000 },
        ],
      },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T14:38:33+07:00",
  },
  {
    id: "aud-0008",
    action: "transaction.create",
    entity_type: "transaction",
    entity_id: "trx-0014",
    module: "transactions",
    summary: "Membuat transaksi INV-20261222-0014 (Tunai, Rp 310.000)",
    actor_id: "usr-kasir",
    actor_name: "Rina Marlina",
    actor_username: "rina.kasir",
    actor_role: "Kasir",
    actor_role_code: "cashier",
    metadata: {
      invoice_number: "INV-20261222-0014",
      total_amount: 310000,
      rounding_adjustment: 0,
      payment_method: "cash",
      item_count: 4,
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T14:32:18+07:00",
  },
  {
    id: "aud-0009",
    action: "vehicle.update",
    entity_type: "vehicle",
    entity_id: "veh-budi-avanza",
    module: "vehicles",
    summary: "Mengubah data kendaraan B 1234 ABC: odometer dari 67.200 menjadi 68.400",
    actor_id: "usr-kasir",
    actor_name: "Rina Marlina",
    actor_username: "rina.kasir",
    actor_role: "Kasir",
    actor_role_code: "cashier",
    metadata: {
      plate_number: "B 1234 ABC",
      changed_fields: ["last_odometer_km"],
      before: {
        plate_number: "B 1234 ABC",
        brand: "Toyota",
        model: "Avanza",
        year: 2019,
        color: "Hitam",
        last_odometer_km: 67200,
      },
      after: {
        plate_number: "B 1234 ABC",
        brand: "Toyota",
        model: "Avanza",
        year: 2019,
        color: "Hitam",
        last_odometer_km: 68400,
      },
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T14:20:40+07:00",
  },
  {
    id: "aud-0010",
    action: "auth.change-password",
    entity_type: "user",
    entity_id: "usr-kasir",
    module: "users",
    summary: "Mengubah kata sandi akun Rina Marlina (rina.kasir)",
    actor_id: "usr-kasir",
    actor_name: "Rina Marlina",
    actor_username: "rina.kasir",
    actor_role: "Kasir",
    actor_role_code: "cashier",
    metadata: {
      name: "Rina Marlina",
      username: "rina.kasir",
      sessions_revoked: 2,
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T14:10:11+07:00",
  },
  {
    id: "aud-0011",
    action: "supplier.create",
    entity_type: "supplier",
    entity_id: "sup-0003",
    module: "suppliers",
    summary: "Menambahkan supplier PT Sumber Otomotif Jaya",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      name: "PT Sumber Otomotif Jaya",
      phone: "021-555-0199",
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T08:25:07+07:00",
  },
  {
    id: "aud-0012",
    action: "catalog_item.status",
    entity_type: "catalog_item",
    entity_id: "svc-ac",
    module: "catalog",
    summary: "Menonaktifkan item katalog Servis AC Mobil",
    actor_id: "usr-owner",
    actor_name: "Andi Wijaya",
    actor_username: "andi.owner",
    actor_role: "Owner",
    actor_role_code: "owner",
    metadata: {
      name: "Servis AC Mobil",
      is_active: false,
    },
    ip_address: "127.0.0.1",
    created_at: "2026-12-22T08:05:29+07:00",
  },
];

export function createSeedDatabase(): Database {
  return {
    roles: roles.map((role) => ({ ...role })),
    rolePermissions: rolePermissions.map((row) => ({ ...row })),
    users: users.map((user) => ({ ...user })),
    categories: categories.map((category) => ({ ...category })),
    suppliers: suppliers.map((supplier) => ({ ...supplier })),
    catalogItems: catalogItems.map((item) => ({ ...item })),
    stockInReceipts: stockInReceipts.map((receipt) => ({ ...receipt })),
    stockInItems: stockInItems.map((item) => ({ ...item })),
    customers: customers.map((customer) => ({ ...customer })),
    vehicles: vehicles.map((v) => ({ ...v })),
    transactions: buildTransactions(),
    auditLogs: auditLogs.map((log) => ({ ...log, metadata: { ...log.metadata } })),
    settings: {
      workshop_name: "AutoPOS Bengkel Mobil",
      workshop_address: "Jl. Raya Otomotif No. 12, Jakarta",
      workshop_phone: "0812-0000-1111",
      receipt_header: "Spesialis Servis & Sparepart Mobil",
      receipt_footer: "Terima kasih atas kepercayaan Anda. Garansi jasa 7 hari.",
      receipt_paper_size: "80mm",
      tax_rate_percent: 0,
      cash_rounding_enabled: true,
      cash_rounding_unit: 100,
      cash_rounding_mode: "nearest",
      currency: "IDR",
    },
    idempotency: new Map(),
    stockInIdempotency: new Map(),
  };
}

export function getDemoToday(): string {
  return todayWib(new Date("2026-12-22T12:00:00+07:00"));
}

export function isLowStock(item: CatalogItemRecord): boolean {
  return item.type === "part" && item.min_stock !== null && item.stock_qty !== null && item.stock_qty <= item.min_stock;
}

export function categoryTypeLabel(type: CategoryType): string {
  if (type === "service") return "Jasa";
  if (type === "part") return "Sparepart";
  return "Jasa & Sparepart";
}
