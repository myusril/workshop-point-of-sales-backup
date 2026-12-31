import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { transactions } from '../src/modules/pos/schema';
import { stockInReceipts } from '../src/modules/catalog/schema';
import { todayWib } from '../src/lib/time';
import { startTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
let ownerToken: string;
let kasirToken: string;
let andiId: string;
let budiId: string;
let andiVehicleId: string;
let budiVehicleId: string;

async function findCatalog(sku: string) {
  const response = await env.request('GET', `/api/v1/catalog-items?q=${encodeURIComponent(sku)}&limit=100`, {
    token: ownerToken,
  });
  return response.json.data.find((item: { sku: string }) => item.sku === sku) as {
    id: string;
    stock_qty: number;
    name: string;
  };
}

async function listTransactions(query = 'limit=100') {
  const response = await env.request('GET', `/api/v1/transactions?${query}`, { token: ownerToken });
  expect(response.status).toBe(200);
  return response.json;
}

async function createPartWithStock(input: {
  sku: string;
  name: string;
  unit?: string;
  sell_price: number;
  min_stock?: number;
  cost_price: number;
  stock_qty: number;
}) {
  const created = await env.request('POST', '/api/v1/catalog-items', {
    token: ownerToken,
    body: {
      sku: input.sku,
      name: input.name,
      type: 'part',
      unit: input.unit ?? 'pcs',
      sell_price: input.sell_price,
      min_stock: input.min_stock ?? 0,
    },
  });
  expect(created.status, JSON.stringify(created.json)).toBe(201);
  const stockIn = await env.request('POST', '/api/v1/stock-ins', {
    token: ownerToken,
    body: {
      items: [
        {
          catalog_item_id: created.json.data.id,
          quantity: input.stock_qty,
          unit_cost: input.cost_price,
        },
      ],
    },
  });
  expect(stockIn.status, JSON.stringify(stockIn.json)).toBe(201);
  return created.json.data as { id: string };
}

beforeAll(async () => {
  env = await startTestEnv();
  await env.seed();
  ownerToken = (await env.login('owner', 'owner12345')).token;
  kasirToken = (await env.login('kasir1', 'kasir12345')).token;

  const andi = await env.request('GET', '/api/v1/customers?q=Andi%20Pratama', { token: ownerToken });
  andiId = andi.json.data[0].id;
  const budi = await env.request('GET', '/api/v1/customers?q=Budi%20Santoso', { token: ownerToken });
  budiId = budi.json.data[0].id;

  const andiVehicles = await env.request('GET', `/api/v1/vehicles?q=B1234ABC`, { token: ownerToken });
  andiVehicleId = andiVehicles.json.data[0].id;
  const budiVehicles = await env.request('GET', `/api/v1/vehicles?q=D4567EFG`, { token: ownerToken });
  budiVehicleId = budiVehicles.json.data[0].id;
});

afterAll(async () => {
  await env.close();
});

describe('transactions POS', () => {
  it('creates a cash transaction with stock decrement, snapshot items, change and invoice number', async () => {
    const jasa = await findCatalog('JSA-002');
    const oli = await findCatalog('OLI-10W40-1L');
    const filter = await findCatalog('FILT-OLI-AVZ').catch(() => null);
    const filterItem = filter ?? (await findCatalog('FLT-OLI-AVZ'));
    const oliStockBefore = oli.stock_qty;
    const filterStockBefore = filterItem.stock_qty;

    const created = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      headers: { 'idempotency-key': 'pos-checkout-001' },
      body: {
        customer_id: andiId,
        vehicle_id: andiVehicleId,
        odometer_km: 46000,
        discount_amount: 0,
        payment_method: 'cash',
        paid_amount: 250000,
        notes: 'Ganti oli + filter',
        items: [
          { catalog_item_id: jasa.id, quantity: 1 },
          { catalog_item_id: oli.id, quantity: 1, notes: '10W-40' },
          { catalog_item_id: filterItem.id, quantity: 1 },
        ],
      },
    });
    expect(created.status).toBe(201);
    const tx = created.json.data;
    expect(tx.invoice_number).toMatch(/^INV-\d{8}-\d{4}$/);
    expect(tx).toMatchObject({
      customer_id: andiId,
      vehicle_id: andiVehicleId,
      odometer_km: 46000,
      subtotal: 230000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 230000,
      payment_method: 'cash',
      paid_amount: 250000,
      change_amount: 20000,
      status: 'completed',
      cashier_id: (await env.login('kasir1', 'kasir12345')).user.id,
    });
    expect(tx.items.map((item: { item_name: string }) => item.item_name)).toEqual([
      'Jasa Ganti Oli & Cek Rem',
      'Oli Mesin 10W-40 1L',
      'Filter Oli Avanza/Xenia',
    ]);
    expect(tx.items.map((item: { line_total: number }) => item.line_total)).toEqual([
      100000, 85000, 45000,
    ]);
    expect(tx.items[1]).toMatchObject({ quantity: 1, unit_price: 85000, item_type: 'part', notes: '10W-40' });
    expect(tx.customer.name).toBe('Andi Pratama');
    expect(tx.vehicle.plate_number).toBe('B 1234 ABC');
    expect(tx.cashier.name).toBe('Budi Kasir');
    expect(tx.workshop.workshop_name).toBe('AutoPOS Bengkel Mobil');
    expect(tx.items[1].unit_cost).toBeNull();

    const ownerDetail = await env.request('GET', `/api/v1/transactions/${tx.id}`, {
      token: ownerToken,
    });
    expect(ownerDetail.status).toBe(200);
    expect(ownerDetail.json.data.items[1].unit_cost).toBe(62000);

    const oliAfter = await findCatalog('OLI-10W40-1L');
    const filterAfter = await findCatalog('FLT-OLI-AVZ');
    expect(oliAfter.stock_qty).toBe(oliStockBefore - 1);
    expect(filterAfter.stock_qty).toBe(filterStockBefore - 1);

    const vehicle = await env.request('GET', `/api/v1/vehicles/${andiVehicleId}`, {
      token: ownerToken,
    });
    expect(vehicle.json.data.last_odometer_km).toBe(46000);

    const next = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(next.status).toBe(201);
    const firstSeq = Number(tx.invoice_number.slice(-4));
    const nextSeq = Number(next.json.data.invoice_number.slice(-4));
    expect(nextSeq).toBe(firstSeq + 1);
    expect(next.json.data.paid_amount).toBe(100000);
    expect(next.json.data.change_amount).toBe(0);
    expect(next.json.data.customer_id).toBeNull();
    expect(next.json.data.vehicle_id).toBeNull();
  });

  it('auto-fills customer from vehicle and rejects mismatched/missing relations atomically', async () => {
    const jasa = await findCatalog('JSA-002');

    const autoFill = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        vehicle_id: budiVehicleId,
        payment_method: 'cash',
        paid_amount: 100000,
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(autoFill.status).toBe(201);
    expect(autoFill.json.data.customer_id).toBe(budiId);
    expect(autoFill.json.data.vehicle_id).toBe(budiVehicleId);
    expect(autoFill.json.data.paid_amount).toBe(100000);

    const afterAutoFill = (await listTransactions()).meta.total;

    const mismatch = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        customer_id: andiId,
        vehicle_id: budiVehicleId,
        payment_method: 'qris',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.json.error.code).toBe('VALIDATION_ERROR');
    expect(mismatch.json.error.details.some((d: { field: string }) => d.field === 'customer_id')).toBe(true);
    expect((await listTransactions()).meta.total).toBe(afterAutoFill);

    const missingCustomer = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        customer_id: '11111111-1111-4111-8111-111111111111',
        payment_method: 'qris',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(missingCustomer.status).toBe(400);
    expect(missingCustomer.json.error.details[0].field).toBe('customer_id');

    const missingVehicle = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        vehicle_id: '11111111-1111-4111-8111-111111111111',
        payment_method: 'qris',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(missingVehicle.status).toBe(400);
    expect(missingVehicle.json.error.details[0].field).toBe('vehicle_id');

    const missingItem = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [
          { catalog_item_id: jasa.id, quantity: 1 },
          { catalog_item_id: '11111111-1111-4111-8111-111111111111', quantity: 1 },
        ],
      },
    });
    expect(missingItem.status).toBe(400);
    expect(missingItem.json.error.details[0].field).toBe('items[1].catalog_item_id');

    const inactiveItem = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: { sku: 'POS-INACTIVE-1', name: 'Item Nonaktif POS', type: 'service', sell_price: 5000 },
    });
    await env.request('PATCH', `/api/v1/catalog-items/${inactiveItem.json.data.id}/status`, {
      token: ownerToken,
      body: { is_active: false },
    });
    const inactiveAttempt = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [{ catalog_item_id: inactiveItem.json.data.id, quantity: 1 }],
      },
    });
    expect(inactiveAttempt.status).toBe(400);
    expect(inactiveAttempt.json.error.details[0].field).toBe('items[0].catalog_item_id');
    expect((await listTransactions()).meta.total).toBe(afterAutoFill);
  });

  it('rejects insufficient stock and rolls back all stock changes', async () => {
    const oli = await findCatalog('OLI-10W40-1L');
    const busi = await findCatalog('BUSI-IR');
    const beforeCount = (await listTransactions()).meta.total;

    const insufficient = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [
          { catalog_item_id: oli.id, quantity: 1 },
          { catalog_item_id: busi.id, quantity: busi.stock_qty + 5 },
        ],
      },
    });
    expect(insufficient.status).toBe(409);
    expect(insufficient.json.error.code).toBe('INSUFFICIENT_STOCK');
    const detail = insufficient.json.error.details.find(
      (d: { item_id: string }) => d.item_id === busi.id,
    );
    expect(detail).toMatchObject({
      field: 'items[1].quantity',
      item_name: 'Busi Iridium',
      requested: busi.stock_qty + 5,
      available: busi.stock_qty,
    });

    const oliAfter = await findCatalog('OLI-10W40-1L');
    expect(oliAfter.stock_qty).toBe(oli.stock_qty);
    expect((await listTransactions()).meta.total).toBe(beforeCount);

    const excessive = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [{ catalog_item_id: oli.id, quantity: oli.stock_qty + 1 }],
      },
    });
    expect(excessive.status).toBe(409);
    expect(excessive.json.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('enforces payment rules, discount validation and tax calculation', async () => {
    const jasa = await findCatalog('JSA-002');

    const underpaid = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'cash',
        paid_amount: 50000,
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(underpaid.status).toBe(422);
    expect(underpaid.json.error.code).toBe('INVALID_PAYMENT_AMOUNT');

    const missingPaid = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'cash',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(missingPaid.status).toBe(422);
    expect(missingPaid.json.error.code).toBe('INVALID_PAYMENT_AMOUNT');

    const tooMuchDiscount = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        discount_amount: 150000,
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(tooMuchDiscount.status).toBe(400);
    expect(tooMuchDiscount.json.error.code).toBe('VALIDATION_ERROR');
    expect(tooMuchDiscount.json.error.details[0].field).toBe('discount_amount');

    const hugePaid = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'cash',
        paid_amount: 3_000_000_000,
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(hugePaid.status).toBe(400);
    expect(hugePaid.json.error.code).toBe('VALIDATION_ERROR');

    const nonCash = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        paid_amount: 1,
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(nonCash.status).toBe(201);
    expect(nonCash.json.data.paid_amount).toBe(100000);
    expect(nonCash.json.data.change_amount).toBe(0);

    const invalidTax = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { tax_rate_percent: 101 },
    });
    expect(invalidTax.status).toBe(400);

    const setTax = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { tax_rate_percent: 10, workshop_name: 'AutoPOS Bengkel Mobil' },
    });
    expect(setTax.status).toBe(200);
    expect(setTax.json.data.tax_rate_percent).toBe(10);

    const taxed = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        discount_amount: 10000,
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(taxed.status).toBe(201);
    expect(taxed.json.data).toMatchObject({
      subtotal: 100000,
      discount_amount: 10000,
      tax_amount: 9000,
      total_amount: 99000,
      paid_amount: 99000,
    });

    const resetTax = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { tax_rate_percent: 0 },
    });
    expect(resetTax.status).toBe(200);

    const kasirSettings = await env.request('GET', '/api/v1/settings', { token: kasirToken });
    expect(kasirSettings.status).toBe(200);
    expect(kasirSettings.json.data.workshop_name).toBe('AutoPOS Bengkel Mobil');
  });


  it('applies cash rounding only for cash payments and records explicit rounding_adjustment', async () => {
    const jasa = await findCatalog('JSA-002');
    const baseBody = {
      payment_method: 'cash' as const,
      discount_amount: 50,
      items: [{ catalog_item_id: jasa.id, quantity: 1 }],
    };
    // Default: enabled Rp100 nearest (half-up): 99_950 -> 100_000 (+50)
    const nearest = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { ...baseBody, paid_amount: 100000 },
    });
    expect(nearest.status).toBe(201);
    expect(nearest.json.data).toMatchObject({
      subtotal: 100000,
      discount_amount: 50,
      total_amount: 99950,
      rounding_adjustment: 50,
      paid_amount: 100000,
      change_amount: 0,
    });

    const underRounded = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { ...baseBody, paid_amount: 99950 },
    });
    expect(underRounded.status).toBe(422);

    const nonCash = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { ...baseBody, payment_method: 'qris' },
    });
    expect(nonCash.status).toBe(201);
    expect(nonCash.json.data).toMatchObject({
      total_amount: 99950,
      rounding_adjustment: 0,
      paid_amount: 99950,
      change_amount: 0,
    });

    const setDown = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { cash_rounding_enabled: true, cash_rounding_unit: 500, cash_rounding_mode: 'down' },
    });
    expect(setDown.status).toBe(200);
    expect(setDown.json.data).toMatchObject({
      cash_rounding_enabled: true,
      cash_rounding_unit: 500,
      cash_rounding_mode: 'down',
    });

    const down = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { ...baseBody, paid_amount: 99950 },
    });
    expect(down.status).toBe(201);
    expect(down.json.data).toMatchObject({
      total_amount: 99950,
      rounding_adjustment: -450,
      paid_amount: 99950,
      change_amount: 450,
    });

    await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { cash_rounding_enabled: true, cash_rounding_unit: 100, cash_rounding_mode: 'nearest' },
    });

    const report = await env.request('GET', `/api/v1/reports/sales?from=${todayWib()}&to=${todayWib()}`, {
      token: ownerToken,
    });
    expect(report.json.data.summary.total_rounding_adjustment).toBe(50 - 450);
    const cashMethod = report.json.data.by_payment_method.find((row: { method: string }) => row.method === 'cash');
    expect(cashMethod.rounding_adjustment).toBe(50 - 450);

    const disabled = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { cash_rounding_enabled: false },
    });
    expect(disabled.json.data.cash_rounding_enabled).toBe(false);
    const noRounding = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { ...baseBody, paid_amount: 99950 },
    });
    expect(noRounding.status).toBe(201);
    expect(noRounding.json.data.rounding_adjustment).toBe(0);

    const invalidUnit = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { cash_rounding_unit: 250 },
    });
    expect(invalidUnit.status).toBe(400);

    await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { cash_rounding_enabled: true, cash_rounding_unit: 100, cash_rounding_mode: 'nearest' },
    });
  });

  it('continues invoice and stock receipt numbering numerically after 9999', async () => {
    const jasa = await findCatalog('JSA-002');
    const today = todayWib();
    const compact = today.replace(/-/g, '');
    const invoicePrefix = `INV-${compact}-`;
    const receiptPrefix = `SIN-${compact}-`;
    const anyTrx = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { payment_method: 'qris', items: [{ catalog_item_id: jasa.id, quantity: 1 }] },
    });
    expect(anyTrx.status).toBe(201);
    await env.database.db
      .update(transactions)
      .set({ invoiceNumber: `${invoicePrefix}9999` })
      .where(eq(transactions.id, anyTrx.json.data.id));
    const nextTrx = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: { payment_method: 'qris', items: [{ catalog_item_id: jasa.id, quantity: 1 }] },
    });
    expect(nextTrx.status).toBe(201);
    expect(nextTrx.json.data.invoice_number).toBe(`${invoicePrefix}10000`);

    const part = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: { sku: `NUM-RCPT-${Date.now()}`, name: 'Part Nomor Nota', type: 'part', unit: 'pcs', sell_price: 10000 },
    });
    expect(part.status).toBe(201);
    const stockIn = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: { items: [{ catalog_item_id: part.json.data.id, quantity: 5, unit_cost: 6000 }] },
    });
    expect(stockIn.status).toBe(201);
    await env.database.db
      .update(stockInReceipts)
      .set({ receiptNumber: `${receiptPrefix}9999` })
      .where(eq(stockInReceipts.id, stockIn.json.data.id));
    const nextStockIn = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: { items: [{ catalog_item_id: part.json.data.id, quantity: 2, unit_cost: 6000 }] },
    });
    expect(nextStockIn.status).toBe(201);
    expect(nextStockIn.json.data.receipt_number).toBe(`${receiptPrefix}10000`);
  });

  it('handles Idempotency-Key replays and conflicts without double stock decrement', async () => {
    const service = await findCatalog('JSA-001');
    const filter = await findCatalog('FLT-OLI-AVZ');
    const stockBefore = filter.stock_qty;
    const countBefore = (await listTransactions()).meta.total;
    const body = {
      payment_method: 'cash',
      paid_amount: 300000,
      notes: 'Idempotency test',
      items: [
        { catalog_item_id: service.id, quantity: 1 },
        { catalog_item_id: filter.id, quantity: 1 },
      ],
    };

    const first = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      headers: { 'idempotency-key': 'pos-idem-001' },
      body,
    });
    expect(first.status).toBe(201);
    const txId = first.json.data.id;
    const stockAfterFirst = (await findCatalog('FLT-OLI-AVZ')).stock_qty;
    expect(stockAfterFirst).toBe(stockBefore - 1);

    const replay = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      headers: { 'idempotency-key': 'pos-idem-001' },
      body,
    });
    expect(replay.status).toBe(200);
    expect(replay.json.data.id).toBe(txId);
    expect((await findCatalog('FLT-OLI-AVZ')).stock_qty).toBe(stockAfterFirst);
    expect((await listTransactions()).meta.total).toBe(countBefore + 1);

    const conflict = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      headers: { 'idempotency-key': 'pos-idem-001' },
      body: {
        ...body,
        items: [
          { catalog_item_id: service.id, quantity: 2 },
          { catalog_item_id: filter.id, quantity: 1 },
        ],
      },
    });
    expect(conflict.status).toBe(409);
    expect(conflict.json.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await findCatalog('FLT-OLI-AVZ')).stock_qty).toBe(stockAfterFirst);

    const differentKey = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      headers: { 'idempotency-key': 'pos-idem-002' },
      body,
    });
    expect(differentKey.status).toBe(201);
    expect(differentKey.json.data.id).not.toBe(txId);
  });

  it('replays concurrent Idempotency-Key requests even when the last unit of stock is consumed', async () => {
    const createdPart = await createPartWithStock({
      sku: 'POS-CONC-REPLAY',
      name: 'Part Replay Konkuren',
      sell_price: 50000,
      cost_price: 30000,
      stock_qty: 1,
      min_stock: 0,
    });
    const partId = createdPart.id;
    const body = {
      payment_method: 'qris',
      items: [{ catalog_item_id: partId, quantity: 1 }],
    };

    const [first, second] = await Promise.all([
      env.request('POST', '/api/v1/transactions', {
        token: kasirToken,
        headers: { 'idempotency-key': 'pos-conc-replay-001' },
        body,
      }),
      env.request('POST', '/api/v1/transactions', {
        token: kasirToken,
        headers: { 'idempotency-key': 'pos-conc-replay-001' },
        body,
      }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(first.json.data.id).toBe(second.json.data.id);
    expect(first.json.data.invoice_number).toBe(second.json.data.invoice_number);
    const replayResponse = first.status === 200 ? first : second;
    expect(replayResponse.status).toBe(200);
    expect((await findCatalog('POS-CONC-REPLAY')).stock_qty).toBe(0);
  });

  it('returns 409 IDEMPOTENCY_CONFLICT for concurrent same-key requests with different payloads', async () => {
    const createdPart = await createPartWithStock({
      sku: 'POS-CONC-CONFLICT',
      name: 'Part Konflik Konkuren',
      sell_price: 50000,
      cost_price: 30000,
      stock_qty: 5,
      min_stock: 0,
    });
    const partId = createdPart.id;

    const [one, two] = await Promise.all([
      env.request('POST', '/api/v1/transactions', {
        token: kasirToken,
        headers: { 'idempotency-key': 'pos-conc-conflict-001' },
        body: { payment_method: 'qris', items: [{ catalog_item_id: partId, quantity: 1 }] },
      }),
      env.request('POST', '/api/v1/transactions', {
        token: kasirToken,
        headers: { 'idempotency-key': 'pos-conc-conflict-001' },
        body: { payment_method: 'qris', items: [{ catalog_item_id: partId, quantity: 2 }] },
      }),
    ]);

    const statuses = [one.status, two.status].sort();
    expect(statuses).toEqual([201, 409]);
    const winner = one.status === 201 ? one : two;
    const loser = one.status === 409 ? one : two;
    expect(loser.json.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(winner.json.data.items[0].quantity).toBeGreaterThanOrEqual(1);
    const winnerQty = winner.json.data.items[0].quantity as number;
    expect((await findCatalog('POS-CONC-CONFLICT')).stock_qty).toBe(5 - winnerQty);
  });

  it('voids transactions, restores stock, and rejects double void', async () => {
    const part = await createPartWithStock({
      sku: 'POS-VOID-PART',
      name: 'Part Untuk Void',
      sell_price: 20000,
      cost_price: 10000,
      stock_qty: 10,
      min_stock: 2,
    });
    const jasa = await findCatalog('JSA-002');

    const created = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'cash',
        paid_amount: 200000,
        items: [
          { catalog_item_id: jasa.id, quantity: 1 },
          { catalog_item_id: part.id, quantity: 3 },
        ],
      },
    });
    expect(created.status).toBe(201);
    expect(created.json.data.total_amount).toBe(160000);
    expect(created.json.data.change_amount).toBe(40000);
    expect((await findCatalog('POS-VOID-PART')).stock_qty).toBe(7);

    const shortReason = await env.request('POST', `/api/v1/transactions/${created.json.data.id}/void`, {
      token: kasirToken,
      body: { void_reason: '  ab  ' },
    });
    expect(shortReason.status).toBe(400);
    expect(shortReason.json.error.code).toBe('VALIDATION_ERROR');

    const voided = await env.request('POST', `/api/v1/transactions/${created.json.data.id}/void`, {
      token: kasirToken,
      body: { void_reason: 'Salah input jumlah sparepart' },
    });
    expect(voided.status).toBe(200);
    expect(voided.json.data).toMatchObject({
      id: created.json.data.id,
      invoice_number: created.json.data.invoice_number,
      status: 'voided',
      void_reason: 'Salah input jumlah sparepart',
      restocked_items_count: 1,
    });
    expect(voided.json.data.voided_at).toBeTruthy();
    expect((await findCatalog('POS-VOID-PART')).stock_qty).toBe(10);

    const again = await env.request('POST', `/api/v1/transactions/${created.json.data.id}/void`, {
      token: kasirToken,
      body: { void_reason: 'Void kedua kali' },
    });
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe('ALREADY_VOIDED');
    expect((await findCatalog('POS-VOID-PART')).stock_qty).toBe(10);

    const detail = await env.request('GET', `/api/v1/transactions/${created.json.data.id}`, {
      token: kasirToken,
    });
    expect(detail.status).toBe(200);
    expect(detail.json.data.status).toBe('voided');
    expect(detail.json.data.void_reason).toBe('Salah input jumlah sparepart');

    const missing = await env.request(
      'POST',
      '/api/v1/transactions/11111111-1111-4111-8111-111111111111/void',
      { token: kasirToken, body: { void_reason: 'Tidak ada transaksi' } },
    );
    expect(missing.status).toBe(404);
  });

  it('lists and filters transactions by query, payment, status, relation, and WIB date', async () => {
    const today = todayWib();
    const all = await env.request('GET', '/api/v1/transactions?limit=100', { token: kasirToken });
    expect(all.status).toBe(200);
    expect(all.json.meta.total).toBeGreaterThanOrEqual(4);
    const sample = all.json.data[0];
    expect(sample).toHaveProperty('invoice_number');
    expect(sample).toHaveProperty('customer_name');
    expect(sample).toHaveProperty('plate_number');
    expect(sample).toHaveProperty('cashier_name');
    expect(sample).toHaveProperty('item_count');
    expect(sample).not.toHaveProperty('items');

    const invoice = await env.request(
      'GET',
      '/api/v1/transactions?q=' + encodeURIComponent(sample.invoice_number),
      { token: kasirToken },
    );
    expect(invoice.json.meta.total).toBe(1);
    expect(invoice.json.data[0].id).toBe(sample.id);

    const byPlate = await env.request('GET', '/api/v1/transactions?q=B1234ABC', { token: kasirToken });
    expect(byPlate.json.data.some((t: { plate_number: string }) => t.plate_number === 'B 1234 ABC')).toBe(true);

    const byCustomerName = await env.request('GET', '/api/v1/transactions?q=Andi%20Pratama', {
      token: kasirToken,
    });
    expect(byCustomerName.json.meta.total).toBeGreaterThanOrEqual(1);
    expect(
      byCustomerName.json.data.every(
        (t: { customer_name: string | null }) => t.customer_name === 'Andi Pratama',
      ),
    ).toBe(true);

    const byPayment = await env.request('GET', '/api/v1/transactions?payment_method=cash&status=completed', {
      token: kasirToken,
    });
    expect(byPayment.json.data.every((t: { payment_method: string; status: string }) => t.payment_method === 'cash' && t.status === 'completed')).toBe(true);

    const voided = await env.request('GET', '/api/v1/transactions?status=voided', { token: kasirToken });
    expect(voided.json.meta.total).toBeGreaterThanOrEqual(1);
    expect(voided.json.data.every((t: { status: string }) => t.status === 'voided')).toBe(true);

    const byVehicle = await env.request(
      'GET',
      `/api/v1/transactions?vehicle_id=${andiVehicleId}&limit=100`,
      { token: kasirToken },
    );
    expect(byVehicle.json.meta.total).toBeGreaterThanOrEqual(1);
    expect(byVehicle.json.data.every((t: { vehicle_id: string }) => t.vehicle_id === andiVehicleId)).toBe(true);

    const todayFilter = await env.request(
      'GET',
      `/api/v1/transactions?from=${today}&to=${today}&limit=100`,
      { token: kasirToken },
    );
    expect(todayFilter.json.meta.total).toBeGreaterThanOrEqual(4);

    const future = await env.request('GET', '/api/v1/transactions?from=2099-01-01&to=2099-01-02', {
      token: kasirToken,
    });
    expect(future.json.meta.total).toBe(0);

    const badDate = await env.request('GET', '/api/v1/transactions?from=bukan-tanggal', {
      token: kasirToken,
    });
    expect(badDate.status).toBe(400);
    expect(badDate.json.error.code).toBe('VALIDATION_ERROR');
    expect(badDate.json.error.details[0].field).toBe('from');

    const missing = await env.request(
      'GET',
      '/api/v1/transactions/11111111-1111-4111-8111-111111111111',
      { token: kasirToken },
    );
    expect(missing.status).toBe(404);
  });

  it('supports receipt_paper_size 58mm/80mm in settings and transaction detail snapshot', async () => {
    const initial = await env.request('GET', '/api/v1/settings', { token: ownerToken });
    expect(initial.status).toBe(200);
    expect(initial.json.data.receipt_paper_size).toBe('80mm');

    const invalid = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { receipt_paper_size: '100mm' },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.json.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.json.error.details[0].field).toBe('receipt_paper_size');

    const set58 = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { receipt_paper_size: '58mm' },
    });
    expect(set58.status).toBe(200);
    expect(set58.json.data.receipt_paper_size).toBe('58mm');

    const after58 = await env.request('GET', '/api/v1/settings', { token: kasirToken });
    expect(after58.status).toBe(200);
    expect(after58.json.data.receipt_paper_size).toBe('58mm');

    const jasa = await findCatalog('JSA-002');
    const created = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(created.status).toBe(201);
    const detail = await env.request('GET', `/api/v1/transactions/${created.json.data.id}`, {
      token: kasirToken,
    });
    expect(detail.status).toBe(200);
    expect(detail.json.data.workshop.receipt_paper_size).toBe('58mm');

    const set80 = await env.request('PATCH', '/api/v1/settings', {
      token: ownerToken,
      body: { receipt_paper_size: '80mm' },
    });
    expect(set80.status).toBe(200);
    expect(set80.json.data.receipt_paper_size).toBe('80mm');

    const detailAfter80 = await env.request('GET', `/api/v1/transactions/${created.json.data.id}`, {
      token: kasirToken,
    });
    expect(detailAfter80.status).toBe(200);
    expect(detailAfter80.json.data.workshop.receipt_paper_size).toBe('80mm');
  });
});
