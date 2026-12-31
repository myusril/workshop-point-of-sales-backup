import { eq } from 'drizzle-orm';
import type { Database } from './db/client';
import type { Services } from './container';
import { hashPassword } from './lib/password';
import { normalizePlate } from './lib/plate';
import { normalizePhone } from './lib/phone';
import { users } from './modules/auth/schema';
import { findRoleByCode } from './modules/auth/role-repository';
import { catalogItems, stockInReceipts } from './modules/catalog/schema';
import { customers, vehicles } from './modules/crm/schema';

const OWNER = { name: 'Pemilik Bengkel', username: 'owner', password: 'owner12345' };
const KASIR = { name: 'Budi Kasir', username: 'kasir1', password: 'kasir12345' };

async function ensureUser(
  db: Database,
  input: { name: string; username: string; password: string; role: 'owner' | 'kasir' },
) {
  const existing = await db.select().from(users).where(eq(users.username, input.username)).limit(1);
  if (existing[0]) return existing[0];
  const role = await findRoleByCode(db, input.role === 'owner' ? 'owner' : 'cashier');
  if (!role) throw new Error('Peran bawaan tidak ditemukan saat seed.');
  const passwordHash = await hashPassword(input.password);
  const inserted = await db
    .insert(users)
    .values({
      name: input.name,
      username: input.username,
      passwordHash,
      role: input.role,
      roleId: role.id,
      isActive: true,
    })
    .returning();
  if (!inserted[0]) throw new Error(`Failed to seed user ${input.username}`);
  return inserted[0];
}

export async function seedDemo(db: Database, services: Services) {
  const owner = await ensureUser(db, { ...OWNER, role: 'owner' });
  await ensureUser(db, { ...KASIR, role: 'kasir' });
  const ownerActor = await services.auth.getAuthUser(owner.id);
  if (!ownerActor) throw new Error('Akun owner seed tidak aktif.');

  const desiredSettings = {
    workshop_name: 'AutoPOS Bengkel Mobil',
    workshop_address: 'Jl. Raya Otomotif No. 12, Jakarta',
    workshop_phone: '0812-0000-1111',
    receipt_header: 'Spesialis Servis & Sparepart Mobil',
    receipt_footer: 'Terima kasih atas kepercayaan Anda. Garansi jasa 7 hari.',
    receipt_paper_size: '80mm' as const,
    tax_rate_percent: 0,
    cash_rounding_enabled: true,
    cash_rounding_unit: 100 as const,
    cash_rounding_mode: 'nearest' as const,
  };
  const currentSettings = await services.system.getSettings();
  const settingsDiffer = (Object.keys(desiredSettings) as Array<keyof typeof desiredSettings>).some(
    (key) => currentSettings[key] !== desiredSettings[key],
  );
  if (settingsDiffer) {
    await services.system.updateSettings(owner.id, desiredSettings);
  }

  const categories = await services.catalog.listCategories({});
  const ensureCategory = async (name: string, type: 'service' | 'part' | 'both', sortOrder: number) => {
    const existing = categories.find((row) => row.name === name);
    if (existing) return existing.id;
    const created = await services.catalog.createCategory(owner.id, {
      name,
      type,
      sort_order: sortOrder,
    });
    categories.push(created);
    return created.id;
  };
  const catService = await ensureCategory('Servis Rutin', 'service', 1);
  const catOli = await ensureCategory('Oli & Cairan', 'part', 2);
  const catRem = await ensureCategory('Rem', 'both', 3);
  const catKelistrikan = await ensureCategory('Kelistrikan', 'both', 4);

  const ensureItem = async (input: {
    sku: string;
    name: string;
    type: 'service' | 'part';
    unit: string;
    sell_price: number;
    min_stock?: number | null;
    category_id: string;
    description?: string;
  }) => {
    const existing = await db
      .select()
      .from(catalogItems)
      .where(eq(catalogItems.sku, input.sku))
      .limit(1);
    if (existing[0]) return existing[0].id;
    const created = await services.catalog.createCatalogItem(owner.id, {
      ...input,
      stock_qty: 0,
      is_active: true,
    });
    return created.id;
  };

  const serviceBerkalaId = await ensureItem({
    sku: 'JSA-001',
    name: 'Servis Berkala Ringan',
    type: 'service',
    unit: 'jasa',
    sell_price: 150000,
    category_id: catService,
    description: 'Pemeriksaan 30 poin + ganti oli mesin standar.',
  });
  const jasaOliId = await ensureItem({
    sku: 'JSA-002',
    name: 'Jasa Ganti Oli & Cek Rem',
    type: 'service',
    unit: 'jasa',
    sell_price: 100000,
    category_id: catService,
  });
  const jasaKampasId = await ensureItem({
    sku: 'JSA-003',
    name: 'Jasa Ganti Kampas Rem Depan',
    type: 'service',
    unit: 'jasa',
    sell_price: 80000,
    category_id: catRem,
  });
  const oliId = await ensureItem({
    sku: 'OLI-10W40-1L',
    name: 'Oli Mesin 10W-40 1L',
    type: 'part',
    unit: 'liter',
    sell_price: 85000,
    min_stock: 5,
    category_id: catOli,
    description: 'Oli mesin sintetik 10W-40 kemasan 1 liter.',
  });
  const filterOliId = await ensureItem({
    sku: 'FLT-OLI-AVZ',
    name: 'Filter Oli Avanza/Xenia',
    type: 'part',
    unit: 'pcs',
    sell_price: 45000,
    min_stock: 3,
    category_id: catOli,
    description: 'Original OEM',
  });
  const kampasId = await ensureItem({
    sku: 'KMP-RM-DPN',
    name: 'Kampas Rem Depan',
    type: 'part',
    unit: 'set',
    sell_price: 120000,
    min_stock: 2,
    category_id: catRem,
  });
  const busiId = await ensureItem({
    sku: 'BUSI-IR',
    name: 'Busi Iridium',
    type: 'part',
    unit: 'pcs',
    sell_price: 65000,
    min_stock: 4,
    category_id: catKelistrikan,
  });

  const ensureSupplier = async (name: string) => {
    const listed = await services.catalog.listSuppliers(
      { search: name },
      { limit: 100, offset: 0 },
    );
    const existing = listed.rows.find(
      (row) => row.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    if (existing) return existing.id;
    const created = await services.catalog.createSupplier(owner.id, { name });
    return created.id;
  };

  const ensureStockIn = async (input: {
    reference_no: string;
    catalog_item_id: string;
    quantity: number;
    unit_cost: number;
    supplier_name: string;
  }) => {
    const existing = await db
      .select({ id: stockInReceipts.id })
      .from(stockInReceipts)
      .where(eq(stockInReceipts.referenceNo, input.reference_no))
      .limit(1);
    if (existing[0]) return;
    const supplierId = await ensureSupplier(input.supplier_name);
    await services.catalog.createStockIn(owner.id, {
      supplier_id: supplierId,
      reference_no: input.reference_no,
      notes: 'Seed demo',
      received_at: new Date().toISOString(),
      items: [
        {
          catalog_item_id: input.catalog_item_id,
          quantity: input.quantity,
          unit_cost: input.unit_cost,
        },
      ],
    });
  };

  await ensureStockIn({
    reference_no: 'SEED-SJ-001',
    catalog_item_id: oliId,
    quantity: 10,
    unit_cost: 62000,
    supplier_name: 'PT Sumber Oli Jaya',
  });
  await ensureStockIn({
    reference_no: 'SEED-SJ-002',
    catalog_item_id: filterOliId,
    quantity: 15,
    unit_cost: 28000,
    supplier_name: 'PT Sumber Oli Jaya',
  });
  await ensureStockIn({
    reference_no: 'SEED-SJ-003',
    catalog_item_id: kampasId,
    quantity: 10,
    unit_cost: 80000,
    supplier_name: 'CV Rem Jaya',
  });
  await ensureStockIn({
    reference_no: 'SEED-SJ-004',
    catalog_item_id: busiId,
    quantity: 2,
    unit_cost: 45000,
    supplier_name: 'Toko Sparepart Mandiri',
  });

  const ensureCustomer = async (input: {
    name: string;
    phone: string;
    notes?: string;
    vehicle?: {
      plate_number: string;
      brand: string;
      model: string;
      year?: number;
      color?: string;
      last_odometer_km?: number;
    };
  }) => {
    const phoneNormalized = normalizePhone(input.phone);
    const existing = await db
      .select()
      .from(customers)
      .where(eq(customers.phoneNormalized, phoneNormalized ?? ''))
      .limit(1);
    if (existing[0]) return existing[0].id;
    const created = await services.crm.createCustomer(owner.id, {
      name: input.name,
      phone: input.phone,
      notes: input.notes,
      initial_vehicle: input.vehicle,
    });
    return created.id;
  };

  const ensureVehicle = async (
    customerId: string,
    input: {
      plate_number: string;
      brand: string;
      model: string;
      year?: number;
      color?: string;
      last_odometer_km?: number;
    },
  ) => {
    const normalized = normalizePlate(input.plate_number);
    const existing = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.plateNormalized, normalized))
      .limit(1);
    if (existing[0]) return existing[0].id;
    const created = await services.crm.createVehicle(owner.id, {
      customer_id: customerId,
      ...input,
    });
    return created.id;
  };

  const andiId = await ensureCustomer({
    name: 'Andi Pratama',
    phone: '0812-9988-7766',
    notes: 'Pelanggan tetap',
    vehicle: {
      plate_number: 'B 1234 ABC',
      brand: 'Toyota',
      model: 'Avanza G',
      year: 2021,
      color: 'Hitam',
      last_odometer_km: 45000,
    },
  });
  const andiAvanzaId = await ensureVehicle(andiId, {
    plate_number: 'B 1234 ABC',
    brand: 'Toyota',
    model: 'Avanza G',
    year: 2021,
    color: 'Hitam',
    last_odometer_km: 45000,
  });
  await ensureVehicle(andiId, {
    plate_number: 'B 9123 KZT',
    brand: 'Honda',
    model: 'Brio Satya',
    year: 2022,
    color: 'Putih',
    last_odometer_km: 22000,
  });
  const budiId = await ensureCustomer({
    name: 'Budi Santoso',
    phone: '0813-1111-2222',
    vehicle: {
      plate_number: 'D 4567 EFG',
      brand: 'Mitsubishi',
      model: 'Xpander',
      year: 2020,
      color: 'Silver',
      last_odometer_km: 30000,
    },
  });
  const budiXpanderId = await ensureVehicle(budiId, {
    plate_number: 'D 4567 EFG',
    brand: 'Mitsubishi',
    model: 'Xpander',
    year: 2020,
    color: 'Silver',
    last_odometer_km: 30000,
  });
  const sitiId = await ensureCustomer({
    name: 'Siti Rahma',
    phone: '0857-3333-4444',
  });

  await services.pos.createTransaction(
    ownerActor,
    {
      customer_id: andiId,
      vehicle_id: andiAvanzaId,
      odometer_km: 45200,
      discount_amount: 0,
      payment_method: 'qris',
      notes: 'Ganti oli mesin + cek rem depan, kampas rem masih tebal 60%.',
      items: [
        { catalog_item_id: jasaOliId, quantity: 1 },
        { catalog_item_id: oliId, quantity: 4, notes: '10W-40' },
        { catalog_item_id: filterOliId, quantity: 1 },
      ],
    },
    'seed-demo-tx-001',
  );

  await services.pos.createTransaction(
    ownerActor,
    {
      customer_id: budiId,
      vehicle_id: budiXpanderId,
      odometer_km: 30100,
      discount_amount: 0,
      payment_method: 'cash',
      paid_amount: 500000,
      notes: 'Servis berkala 30.000 km + ganti kampas rem depan.',
      items: [
        { catalog_item_id: serviceBerkalaId, quantity: 1 },
        { catalog_item_id: oliId, quantity: 2 },
        { catalog_item_id: kampasId, quantity: 1 },
      ],
    },
    'seed-demo-tx-002',
  );

  await services.pos.createTransaction(
    ownerActor,
    {
      discount_amount: 0,
      payment_method: 'cash',
      paid_amount: 150000,
      notes: 'Pembelian sparepart walk-in.',
      items: [
        { catalog_item_id: filterOliId, quantity: 1 },
        { catalog_item_id: busiId, quantity: 1 },
      ],
    },
    'seed-demo-tx-003',
  );

  await services.pos.createTransaction(
    ownerActor,
    {
      customer_id: sitiId,
      discount_amount: 0,
      payment_method: 'cash',
      paid_amount: 200000,
      notes: 'Servis berkala ringan.',
      items: [{ catalog_item_id: serviceBerkalaId, quantity: 1 }],
    },
    'seed-demo-tx-004',
  );

  void jasaKampasId;

  return {
    credentials: {
      owner: { username: OWNER.username, password: OWNER.password },
      kasir: { username: KASIR.username, password: KASIR.password },
    },
  };
}
