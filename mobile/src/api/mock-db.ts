import { formatPlate, getWibParts, normalizePlate, type CatalogItemType, type PaymentMethod, type TransactionStatus } from "../lib/format";
import type { WorkshopSettings } from "./types";

export interface MockUser {
  id: string;
  name: string;
  username: string;
  password: string;
  role: "owner" | "kasir";
  is_active: boolean;
}

export interface MockCatalogItem {
  id: string;
  category_id: string | null;
  category_name: string | null;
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

export interface MockVehicle {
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

export interface MockCustomer {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

export interface MockTransactionItem {
  id: string;
  catalog_item_id: string;
  item_type: CatalogItemType;
  item_name: string;
  item_unit: string;
  quantity: number;
  unit_price: number;
  unit_cost: number | null;
  line_total: number;
  notes: string | null;
}

export interface MockTransaction {
  id: string;
  invoice_number: string;
  customer_id: string | null;
  vehicle_id: string | null;
  odometer_km: number | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  rounding_adjustment?: number;
  payment_method: PaymentMethod;
  paid_amount: number;
  change_amount: number;
  status: TransactionStatus;
  notes: string | null;
  void_reason: string | null;
  voided_at: string | null;
  voided_by: string | null;
  cashier_id: string;
  transacted_at: string;
  created_at: string;
  updated_at: string;
  items: MockTransactionItem[];
}

export interface MockDatabase {
  users: MockUser[];
  catalogItems: MockCatalogItem[];
  customers: MockCustomer[];
  vehicles: MockVehicle[];
  transactions: MockTransaction[];
  settings: WorkshopSettings;
  idempotency: Map<string, { hash: string; transactionId: string }>;
  counters: { transaction: number; customer: number; vehicle: number };
}

function wibDateAt(now: Date, hours: number, minutes: number): string {
  const p = getWibParts(now);
  const utc = Date.UTC(p.year, p.monthIndex, p.day, hours - 7, minutes, 0, 0);
  return new Date(utc).toISOString();
}

function wibPastDate(now: Date, daysAgo: number, hours: number, minutes: number): string {
  const p = getWibParts(now);
  const utc = Date.UTC(p.year, p.monthIndex, p.day - daysAgo, hours - 7, minutes, 0, 0);
  return new Date(utc).toISOString();
}

function wibDateCompact(now: Date, daysAgo = 0): string {
  const p = getWibParts(now);
  const utc = Date.UTC(p.year, p.monthIndex, p.day - daysAgo);
  const d = new Date(utc);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

function txItem(
  id: string,
  catalogItemId: string,
  itemType: CatalogItemType,
  name: string,
  unit: string,
  quantity: number,
  unitPrice: number,
  unitCost: number | null,
): MockTransactionItem {
  return {
    id,
    catalog_item_id: catalogItemId,
    item_type: itemType,
    item_name: name,
    item_unit: unit,
    quantity,
    unit_price: unitPrice,
    unit_cost: unitCost,
    line_total: quantity * unitPrice,
    notes: null,
  };
}

export function createMockDatabase(now: () => Date = () => new Date()): MockDatabase {
  const current = now();
  const settings: WorkshopSettings = {
    workshop_name: "Bengkel Maju Jaya",
    workshop_address: "Jl. Raya Bogor No. 128, Jakarta Timur",
    workshop_phone: "021-8090-1122",
    receipt_header: "Spesialis Servis & Sparepart Mobil",
    receipt_footer: "Terima kasih sudah servis\ndi bengkel kami.\nSimpan nota ini untuk\nriwayat kendaraan Anda.",
    receipt_paper_size: "80mm",
    tax_rate_percent: 0,
    cash_rounding_enabled: true,
    cash_rounding_unit: 100,
    cash_rounding_mode: "nearest",
    currency: "IDR",
  };

  const users: MockUser[] = [
    { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", password: "kasir2026", role: "kasir", is_active: true },
    { id: "usr-owner", name: "Andi Wijaya", username: "andi.owner", password: "owner2026", role: "owner", is_active: true },
  ];

  const catalogItems: MockCatalogItem[] = [
    {
      id: "svc-oli",
      category_id: "cat-servis-rutin",
      category_name: "Servis Rutin",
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
      category_name: "Servis Rem",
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
      category_name: "Servis Mesin",
      sku: "JSA-TUNEUP",
      name: "Tune Up Mesin",
      type: "service",
      unit: "jasa",
      sell_price: 150000,
      cost_price: null,
      stock_qty: null,
      min_stock: null,
      description: "Tune up mesin lengkap, estimasi 60 menit.",
      is_active: true,
    },
    {
      id: "svc-kelistrikan",
      category_id: "cat-servis-mesin",
      category_name: "Servis Mesin",
      sku: "JSA-KELISTRIKAN",
      name: "Servis Kelistrikan",
      type: "service",
      unit: "jasa",
      sell_price: 90000,
      cost_price: null,
      stock_qty: null,
      min_stock: null,
      description: "Pemeriksaan dan perbaikan kelistrikan, estimasi 30 menit.",
      is_active: true,
    },
    {
      id: "part-filter-oli",
      category_id: "cat-filter",
      category_name: "Filter",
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
      category_name: "Oli & Cairan",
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
      category_name: "Rem & Kopling",
      sku: "KMP-REM-DPN",
      name: "Kampas Rem Depan",
      type: "part",
      unit: "pcs",
      sell_price: 145000,
      cost_price: 98000,
      stock_qty: 6,
      min_stock: 6,
      description: "Kampas rem depan OEM.",
      is_active: true,
    },
    {
      id: "part-busi",
      category_id: "cat-kelistrikan",
      category_name: "Kelistrikan",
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
      id: "part-filter-udara",
      category_id: "cat-filter",
      category_name: "Filter",
      sku: "FLT-UDR-OEM",
      name: "Filter Udara",
      type: "part",
      unit: "pcs",
      sell_price: 55000,
      cost_price: 36000,
      stock_qty: 12,
      min_stock: 5,
      description: "Filter udara OEM.",
      is_active: true,
    },
    {
      id: "part-aki",
      category_id: "cat-kelistrikan",
      category_name: "Kelistrikan",
      sku: "AKI-12V-45",
      name: "Aki 12V 45Ah",
      type: "part",
      unit: "pcs",
      sell_price: 620000,
      cost_price: 510000,
      stock_qty: 8,
      min_stock: 5,
      description: "Aki basah 12V 45Ah.",
      is_active: true,
    },
  ];

  const customers: MockCustomer[] = [
    { id: "cust-budi", name: "Budi Santoso", phone: "0812-3456-7890", notes: "Pelanggan tetap", is_active: true, created_at: wibPastDate(current, 300, 9, 0) },
    { id: "cust-siti", name: "Siti Rahma", phone: "0857-1122-3344", notes: null, is_active: true, created_at: wibPastDate(current, 200, 10, 0) },
    { id: "cust-rudi", name: "Rudi Hartono", phone: "0813-2233-4455", notes: null, is_active: true, created_at: wibPastDate(current, 150, 13, 0) },
    { id: "cust-agus", name: "Agus Pratama", phone: "0813-9988-7766", notes: "Sering servis rutin", is_active: true, created_at: wibPastDate(current, 120, 11, 0) },
  ];

  const vehicles: MockVehicle[] = [
    {
      id: "veh-budi",
      customer_id: "cust-budi",
      plate_number: "B 1234 KJT",
      plate_normalized: "B1234KJT",
      brand: "Toyota",
      model: "Avanza",
      year: 2019,
      color: "Silver",
      last_odometer_km: 68400,
      notes: null,
      is_active: true,
    },
    {
      id: "veh-siti",
      customer_id: "cust-siti",
      plate_number: "D 8890 XYZ",
      plate_normalized: "D8890XYZ",
      brand: "Honda",
      model: "Brio",
      year: 2020,
      color: "Putih",
      last_odometer_km: 42300,
      notes: null,
      is_active: true,
    },
    {
      id: "veh-rudi",
      customer_id: "cust-rudi",
      plate_number: "F 2109 KL",
      plate_normalized: "F2109KL",
      brand: "Toyota",
      model: "Fortuner",
      year: 2018,
      color: "Hitam",
      last_odometer_km: 96500,
      notes: null,
      is_active: true,
    },
    {
      id: "veh-agus",
      customer_id: "cust-agus",
      plate_number: "B 4521 FGH",
      plate_normalized: "B4521FGH",
      brand: "Mitsubishi",
      model: "Xpander",
      year: 2022,
      color: "Abu-abu",
      last_odometer_km: 31000,
      notes: null,
      is_active: true,
    },
  ];

  const todayAt = (h: number, m: number) => wibDateAt(current, h, m);
  const pastAt = (days: number, h: number, m: number) => wibPastDate(current, days, h, m);

  const transactions: MockTransaction[] = [
    {
      id: "trx-018",
      invoice_number: `INV-${wibDateCompact(current)}-018`,
      customer_id: "cust-budi",
      vehicle_id: "veh-budi",
      odometer_km: 68400,
      subtotal: 295000,
      discount_amount: 15000,
      tax_amount: 0,
      total_amount: 280000,
      payment_method: "cash",
      paid_amount: 300000,
      change_amount: 20000,
      status: "completed",
      notes: "Servis rutin 10.000 km, ganti oli mesin & filter.",
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: "usr-kasir",
      transacted_at: todayAt(14, 32),
      created_at: todayAt(14, 32),
      updated_at: todayAt(14, 32),
      items: [
        txItem("ti-018-1", "svc-oli", "service", "Ganti Oli Mesin", "jasa", 1, 75000, null),
        txItem("ti-018-2", "svc-rem", "service", "Servis Rem Depan", "jasa", 1, 120000, null),
        txItem("ti-018-3", "part-filter-oli", "part", "Filter Oli", "pcs", 1, 35000, 22000),
        txItem("ti-018-4", "part-oli", "part", "Oli Mesin 10W-40 1L", "liter", 1, 65000, 48000),
      ],
    },
    {
      id: "trx-017",
      invoice_number: `INV-${wibDateCompact(current)}-017`,
      customer_id: "cust-siti",
      vehicle_id: "veh-siti",
      odometer_km: 42300,
      subtotal: 420000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 420000,
      payment_method: "qris",
      paid_amount: 420000,
      change_amount: 0,
      status: "completed",
      notes: "Servis rem depan dan kelistrikan.",
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: "usr-kasir",
      transacted_at: todayAt(13, 5),
      created_at: todayAt(13, 5),
      updated_at: todayAt(13, 5),
      items: [
        txItem("ti-017-1", "svc-rem", "service", "Servis Rem Depan", "jasa", 1, 120000, null),
        txItem("ti-017-2", "svc-kelistrikan", "service", "Servis Kelistrikan", "jasa", 1, 90000, null),
        txItem("ti-017-3", "part-kampas", "part", "Kampas Rem Depan", "pcs", 1, 145000, 98000),
        txItem("ti-017-4", "part-oli", "part", "Oli Mesin 10W-40 1L", "liter", 1, 65000, 48000),
      ],
    },
    {
      id: "trx-016",
      invoice_number: `INV-${wibDateCompact(current)}-016`,
      customer_id: "cust-rudi",
      vehicle_id: "veh-rudi",
      odometer_km: 96500,
      subtotal: 620000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 620000,
      payment_method: "transfer",
      paid_amount: 620000,
      change_amount: 0,
      status: "completed",
      notes: "Paket servis mesin dan filter.",
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: "usr-kasir",
      transacted_at: todayAt(11, 20),
      created_at: todayAt(11, 20),
      updated_at: todayAt(11, 20),
      items: [
        txItem("ti-016-1", "svc-rem", "service", "Servis Rem Depan", "jasa", 1, 120000, null),
        txItem("ti-016-2", "svc-tuneup", "service", "Tune Up Mesin", "jasa", 1, 150000, null),
        txItem("ti-016-3", "part-oli", "part", "Oli Mesin 10W-40 1L", "liter", 4, 65000, 48000),
        txItem("ti-016-4", "part-filter-oli", "part", "Filter Oli", "pcs", 1, 35000, 22000),
        txItem("ti-016-5", "part-filter-udara", "part", "Filter Udara", "pcs", 1, 55000, 36000),
      ],
    },
    {
      id: "trx-015",
      invoice_number: `INV-${wibDateCompact(current)}-015`,
      customer_id: "cust-agus",
      vehicle_id: "veh-agus",
      odometer_km: 31000,
      subtotal: 185000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 185000,
      payment_method: "cash",
      paid_amount: 200000,
      change_amount: 15000,
      status: "completed",
      notes: null,
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: "usr-kasir",
      transacted_at: todayAt(10, 2),
      created_at: todayAt(10, 2),
      updated_at: todayAt(10, 2),
      items: [
        txItem("ti-015-1", "svc-rem", "service", "Servis Rem Depan", "jasa", 1, 120000, null),
        txItem("ti-015-2", "part-oli", "part", "Oli Mesin 10W-40 1L", "liter", 1, 65000, 48000),
      ],
    },
    {
      id: "trx-old-1",
      invoice_number: `INV-${wibDateCompact(current, 15)}-011`,
      customer_id: "cust-budi",
      vehicle_id: "veh-budi",
      odometer_km: 67100,
      subtotal: 295000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 295000,
      payment_method: "cash",
      paid_amount: 300000,
      change_amount: 5000,
      status: "completed",
      notes: null,
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: "usr-kasir",
      transacted_at: pastAt(15, 10, 15),
      created_at: pastAt(15, 10, 15),
      updated_at: pastAt(15, 10, 15),
      items: [
        txItem("ti-old1-1", "svc-oli", "service", "Ganti Oli Mesin", "jasa", 1, 75000, null),
        txItem("ti-old1-2", "svc-rem", "service", "Servis Rem Depan", "jasa", 1, 120000, null),
        txItem("ti-old1-3", "part-filter-oli", "part", "Filter Oli", "pcs", 1, 35000, 22000),
        txItem("ti-old1-4", "part-oli", "part", "Oli Mesin 10W-40 1L", "liter", 1, 65000, 48000),
      ],
    },
    {
      id: "trx-old-2",
      invoice_number: `INV-${wibDateCompact(current, 54)}-007`,
      customer_id: "cust-budi",
      vehicle_id: "veh-budi",
      odometer_km: 61200,
      subtotal: 420000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 420000,
      payment_method: "qris",
      paid_amount: 420000,
      change_amount: 0,
      status: "completed",
      notes: null,
      void_reason: null,
      voided_at: null,
      voided_by: null,
      cashier_id: "usr-kasir",
      transacted_at: pastAt(54, 9, 40),
      created_at: pastAt(54, 9, 40),
      updated_at: pastAt(54, 9, 40),
      items: [
        txItem("ti-old2-1", "svc-rem", "service", "Servis Rem Depan", "jasa", 1, 120000, null),
        txItem("ti-old2-2", "svc-tuneup", "service", "Tune Up Mesin", "jasa", 1, 150000, null),
        txItem("ti-old2-3", "part-kampas", "part", "Kampas Rem Depan", "pcs", 1, 145000, 98000),
        txItem("ti-old2-4", "part-busi", "part", "Busi Iridium", "pcs", 1, 85000, 52000),
      ],
    },
    {
      id: "trx-old-3",
      invoice_number: `INV-${wibDateCompact(current, 76)}-003`,
      customer_id: "cust-budi",
      vehicle_id: "veh-budi",
      odometer_km: 58900,
      subtotal: 585000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 585000,
      payment_method: "transfer",
      paid_amount: 675000,
      change_amount: 0,
      status: "voided",
      notes: null,
      void_reason: "Salah pilih kendaraan pelanggan.",
      voided_at: pastAt(76, 16, 30),
      voided_by: "usr-kasir",
      cashier_id: "usr-kasir",
      transacted_at: pastAt(76, 16, 5),
      created_at: pastAt(76, 16, 5),
      updated_at: pastAt(76, 16, 30),
      items: [
        txItem("ti-old3-1", "svc-tuneup", "service", "Tune Up Mesin", "jasa", 1, 150000, null),
        txItem("ti-old3-2", "part-oli", "part", "Oli Mesin 10W-40 1L", "liter", 4, 65000, 48000),
        txItem("ti-old3-3", "part-busi", "part", "Busi Iridium", "pcs", 1, 85000, 52000),
        txItem("ti-old3-4", "svc-kelistrikan", "service", "Servis Kelistrikan", "jasa", 1, 90000, null),
      ],
    },
  ];

  return {
    users,
    catalogItems,
    customers,
    vehicles,
    transactions,
    settings,
    idempotency: new Map(),
    counters: { transaction: 18, customer: customers.length, vehicle: vehicles.length },
  };
}

export function vehicleDisplayName(vehicle: Pick<MockVehicle, "brand" | "model" | "year">): string {
  return [vehicle.brand, vehicle.model, vehicle.year].filter((part) => part !== null && part !== undefined && part !== "").join(" ");
}

export function toPublicPlate(plate: string): string {
  return formatPlate(normalizePlate(plate));
}
