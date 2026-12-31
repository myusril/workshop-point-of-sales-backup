import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDemo } from '../src/seed-data';
import { startTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
let ownerToken: string;
let kasirToken: string;

beforeAll(async () => {
  env = await startTestEnv();
  await env.seed();
  ownerToken = (await env.login('owner', 'owner12345')).token;
  kasirToken = (await env.login('kasir1', 'kasir12345')).token;
});

afterAll(async () => {
  await env.close();
});

async function findItemBySku(sku: string, token = ownerToken) {
  const response = await env.request(
    'GET',
    `/api/v1/catalog-items?q=${encodeURIComponent(sku)}&limit=100`,
    { token },
  );
  expect(response.status).toBe(200);
  return response.json.data.find((item: { sku: string }) => item.sku === sku);
}

async function createPart(sku: string, name: string, extra: Record<string, unknown> = {}) {
  const response = await env.request('POST', '/api/v1/catalog-items', {
    token: ownerToken,
    body: {
      sku,
      name,
      type: 'part',
      unit: 'pcs',
      sell_price: 50000,
      ...extra,
    },
  });
  expect(response.status, JSON.stringify(response.json)).toBe(201);
  return response.json.data as { id: string; stock_qty: number; cost_price: number | null };
}

async function stockIn(body: Record<string, unknown>, token = ownerToken) {
  return env.request('POST', '/api/v1/stock-ins', { token, body });
}

async function createSupplier(body: Record<string, unknown>) {
  const response = await env.request('POST', '/api/v1/suppliers', {
    token: ownerToken,
    body,
  });
  expect(response.status, JSON.stringify(response.json)).toBe(201);
  return response.json.data as { id: string; name: string; is_active: boolean };
}

describe('categories', () => {
  it('creates, lists, updates categories and rejects duplicates', async () => {
    const created = await env.request('POST', '/api/v1/categories', {
      token: ownerToken,
      body: { name: 'Aksesoris', type: 'part', sort_order: 9 },
    });
    expect(created.status).toBe(201);
    expect(created.json.data).toMatchObject({ name: 'Aksesoris', type: 'part', sort_order: 9 });

    const duplicate = await env.request('POST', '/api/v1/categories', {
      token: ownerToken,
      body: { name: 'Aksesoris', type: 'part' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json.error.code).toBe('DUPLICATE_CATEGORY');

    const updated = await env.request('PATCH', `/api/v1/categories/${created.json.data.id}`, {
      token: ownerToken,
      body: { name: 'Aksesoris & Variasi', sort_order: 10 },
    });
    expect(updated.status).toBe(200);
    expect(updated.json.data.name).toBe('Aksesoris & Variasi');

    const listed = await env.request('GET', '/api/v1/categories?type=part', { token: kasirToken });
    expect(listed.status).toBe(200);
    expect(listed.json.data.some((c: { name: string }) => c.name === 'Aksesoris & Variasi')).toBe(true);
    expect(listed.json.data.every((c: { type: string }) => c.type === 'part')).toBe(true);

    const invalid = await env.request('POST', '/api/v1/categories', {
      token: ownerToken,
      body: { name: '' },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.json.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('catalog items', () => {
  it('applies type defaults and validates part initial stock/cost', async () => {
    const serviceItem = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: {
        name: 'Jasa Cek Aki',
        type: 'service',
        sell_price: 50000,
        cost_price: 20000,
        stock_qty: 99,
        min_stock: 5,
      },
    });
    expect(serviceItem.status).toBe(201);
    expect(serviceItem.json.data).toMatchObject({
      type: 'service',
      unit: 'jasa',
      stock_qty: null,
      min_stock: null,
      is_low_stock: false,
      cost_price: 20000,
    });

    const partItem = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: {
        sku: 'TEST-PART-01',
        name: 'Part Test',
        type: 'part',
        sell_price: 10000,
        stock_qty: 0,
        min_stock: 4,
      },
    });
    expect(partItem.status).toBe(201);
    expect(partItem.json.data).toMatchObject({
      type: 'part',
      unit: 'pcs',
      stock_qty: 0,
      cost_price: null,
      min_stock: 4,
      is_low_stock: true,
    });

    const partWithCost = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: {
        sku: 'TEST-PART-COST',
        name: 'Part Dengan Modal',
        type: 'part',
        sell_price: 10000,
        cost_price: 7000,
      },
    });
    expect(partWithCost.status).toBe(400);
    expect(partWithCost.json.error.code).toBe('VALIDATION_ERROR');
    expect(partWithCost.json.error.details.some((d: { field: string }) => d.field === 'cost_price')).toBe(true);

    const partWithStock = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: {
        sku: 'TEST-PART-STOCK',
        name: 'Part Dengan Stok Awal',
        type: 'part',
        sell_price: 10000,
        stock_qty: 5,
      },
    });
    expect(partWithStock.status).toBe(400);
    expect(partWithStock.json.error.code).toBe('VALIDATION_ERROR');
    expect(partWithStock.json.error.details.some((d: { field: string }) => d.field === 'stock_qty')).toBe(true);

    const duplicateSku = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: { sku: 'TEST-PART-01', name: 'Part Lain', type: 'part', sell_price: 1000 },
    });
    expect(duplicateSku.status).toBe(409);
    expect(duplicateSku.json.error.code).toBe('DUPLICATE_SKU');

    const badCategory = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: {
        name: 'Tanpa Kategori',
        type: 'service',
        sell_price: 1000,
        category_id: '11111111-1111-4111-8111-111111111111',
      },
    });
    expect(badCategory.status).toBe(400);
    expect(badCategory.json.error.code).toBe('VALIDATION_ERROR');
    expect(badCategory.json.error.details.some((d: { field: string }) => d.field === 'category_id')).toBe(true);
  });

  it('hides cost_price and inactive items for kasir', async () => {
    const ownerList = await env.request('GET', '/api/v1/catalog-items?q=OLI-10W40-1L', {
      token: ownerToken,
    });
    expect(ownerList.status).toBe(200);
    const ownerItem = ownerList.json.data[0];
    expect(ownerItem.cost_price).toBe(62000);
    expect(ownerItem.stock_qty).toBe(4);
    expect(ownerItem.is_low_stock).toBe(true);

    const kasirList = await env.request('GET', '/api/v1/catalog-items?q=OLI-10W40-1L', {
      token: kasirToken,
    });
    expect(kasirList.json.data[0].cost_price).toBeNull();
    expect(kasirList.json.data[0].stock_qty).toBe(4);

    const created = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: { sku: 'INACTIVE-01', name: 'Item Nonaktif', type: 'service', sell_price: 1000 },
    });
    expect(created.status).toBe(201);
    const id = created.json.data.id;
    const deactivated = await env.request('PATCH', `/api/v1/catalog-items/${id}/status`, {
      token: ownerToken,
      body: { is_active: false },
    });
    expect(deactivated.status).toBe(200);
    expect(deactivated.json.data).toEqual({ id, is_active: false });

    const kasirDetail = await env.request('GET', `/api/v1/catalog-items/${id}`, {
      token: kasirToken,
    });
    expect(kasirDetail.status).toBe(404);
    const ownerDetail = await env.request('GET', `/api/v1/catalog-items/${id}`, {
      token: ownerToken,
    });
    expect(ownerDetail.status).toBe(200);

    const kasirActiveOnly = await env.request('GET', '/api/v1/catalog-items?is_active=false&limit=100', {
      token: kasirToken,
    });
    expect(kasirActiveOnly.status).toBe(200);
    expect(kasirActiveOnly.json.data.every((item: { is_active: boolean }) => item.is_active)).toBe(true);
    expect(kasirActiveOnly.json.data.some((item: { id: string }) => item.id === id)).toBe(false);

    const lowStock = await env.request('GET', '/api/v1/catalog-items?low_stock=true&limit=100', {
      token: ownerToken,
    });
    expect(lowStock.status).toBe(200);
    expect(lowStock.json.data.every((item: { is_low_stock: boolean }) => item.is_low_stock)).toBe(true);
    expect(lowStock.json.data.some((item: { sku: string }) => item.sku === 'OLI-10W40-1L')).toBe(true);
  });

  it('rejects integer values beyond PostgreSQL int4 range with 400', async () => {
    const itemResponse = await env.request('POST', '/api/v1/catalog-items', {
      token: ownerToken,
      body: { name: 'Harga Raksasa', type: 'service', sell_price: 3_000_000_000 },
    });
    expect(itemResponse.status).toBe(400);
    expect(itemResponse.json.error.code).toBe('VALIDATION_ERROR');

    const part = await findItemBySku('TEST-PART-01');
    const patchResponse = await env.request('PATCH', `/api/v1/catalog-items/${part.id}`, {
      token: ownerToken,
      body: { sell_price: 3_000_000_000 },
    });
    expect(patchResponse.status).toBe(400);
    expect(patchResponse.json.error.code).toBe('VALIDATION_ERROR');

    const stockInResponse = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 3_000_000_000 }],
    });
    expect(stockInResponse.status).toBe(400);
    expect(stockInResponse.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('does not allow changing type, stock_qty, or part cost_price via PATCH', async () => {
    const item = await findItemBySku('TEST-PART-01');

    const forbiddenType = await env.request('PATCH', `/api/v1/catalog-items/${item.id}`, {
      token: ownerToken,
      body: { type: 'service' },
    });
    expect(forbiddenType.status).toBe(400);
    expect(forbiddenType.json.error.code).toBe('VALIDATION_ERROR');
    expect(forbiddenType.json.error.details.some((d: { field: string }) => d.field === 'type')).toBe(true);

    const forbiddenStock = await env.request('PATCH', `/api/v1/catalog-items/${item.id}`, {
      token: ownerToken,
      body: { stock_qty: 500 },
    });
    expect(forbiddenStock.status).toBe(400);
    expect(forbiddenStock.json.error.code).toBe('VALIDATION_ERROR');
    expect(forbiddenStock.json.error.details.some((d: { field: string }) => d.field === 'stock_qty')).toBe(true);

    const forbiddenCost = await env.request('PATCH', `/api/v1/catalog-items/${item.id}`, {
      token: ownerToken,
      body: { cost_price: 9000 },
    });
    expect(forbiddenCost.status).toBe(400);
    expect(forbiddenCost.json.error.code).toBe('VALIDATION_ERROR');
    expect(forbiddenCost.json.error.details.some((d: { field: string }) => d.field === 'cost_price')).toBe(true);

    const valid = await env.request('PATCH', `/api/v1/catalog-items/${item.id}`, {
      token: ownerToken,
      body: { name: 'Part Test Update', min_stock: 2 },
    });
    expect(valid.status).toBe(200);
    expect(valid.json.data.stock_qty).toBe(0);
    expect(valid.json.data.type).toBe('part');
    expect(valid.json.data.min_stock).toBe(2);
  });
});

describe('stock-in multi-item & moving weighted average', () => {
  it('records a multi-item receipt atomically and exposes list/detail views', async () => {
    const partA = await createPart('SI-MULTI-A', 'Part Multi A');
    const partB = await createPart('SI-MULTI-B', 'Part Multi B');

    const supplier = await createSupplier({ name: 'PT Supplier Multi Item' });
    const created = await stockIn({
      supplier_id: supplier.id,
      reference_no: 'SJ-MULTI-001',
      notes: 'Restok rutin Desember',
      received_at: '2026-12-22T09:00:00Z',
      items: [
        { catalog_item_id: partA.id, quantity: 20, unit_cost: 60000 },
        { catalog_item_id: partB.id, quantity: 10, unit_cost: 28000 },
      ],
    });
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    const receipt = created.json.data;
    expect(receipt.receipt_number).toMatch(/^SIN-\d{8}-\d{4}$/);
    expect(receipt).toMatchObject({
      supplier_id: supplier.id,
      supplier_name: 'PT Supplier Multi Item',
      reference_no: 'SJ-MULTI-001',
      notes: 'Restok rutin Desember',
      items_count: 2,
      total_quantity: 30,
      total_cost: 1480000,
      created_by_name: 'Pemilik Bengkel',
    });
    const itemA = receipt.items.find((i: { catalog_item_id: string }) => i.catalog_item_id === partA.id);
    const itemB = receipt.items.find((i: { catalog_item_id: string }) => i.catalog_item_id === partB.id);
    expect(itemA).toMatchObject({
      item_name: 'Part Multi A',
      item_sku: 'SI-MULTI-A',
      item_unit: 'pcs',
      quantity: 20,
      unit_cost: 60000,
      line_total: 1200000,
      previous_stock_qty: 0,
      new_stock_qty: 20,
      previous_cost_price: null,
      new_cost_price: 60000,
    });
    expect(itemB).toMatchObject({
      quantity: 10,
      unit_cost: 28000,
      line_total: 280000,
      previous_stock_qty: 0,
      new_stock_qty: 10,
      previous_cost_price: null,
      new_cost_price: 28000,
    });

    const detail = await env.request('GET', `/api/v1/stock-ins/${receipt.id}`, { token: ownerToken });
    expect(detail.status).toBe(200);
    expect(detail.json.data).toEqual(receipt);

    const list = await env.request('GET', '/api/v1/stock-ins?q=SJ-MULTI-001', { token: ownerToken });
    expect(list.status).toBe(200);
    expect(list.json.meta.total).toBe(1);
    expect(list.json.data[0]).toMatchObject({
      id: receipt.id,
      receipt_number: receipt.receipt_number,
      items_count: 2,
      total_quantity: 30,
      total_cost: 1480000,
      created_by_name: 'Pemilik Bengkel',
    });
    expect(list.json.data[0].items[0]).not.toHaveProperty('previous_stock_qty');
    expect(list.json.data[0].items[0]).toHaveProperty('item_unit', 'pcs');

    const byItem = await env.request('GET', `/api/v1/stock-ins?catalog_item_id=${partB.id}`, {
      token: ownerToken,
    });
    expect(byItem.status).toBe(200);
    expect(byItem.json.data.some((r: { id: string }) => r.id === receipt.id)).toBe(true);

    const byItemName = await env.request('GET', '/api/v1/stock-ins?q=Part%20Multi%20A', {
      token: ownerToken,
    });
    expect(byItemName.json.data.some((r: { id: string }) => r.id === receipt.id)).toBe(true);

    const aAfter = (await env.request('GET', `/api/v1/catalog-items/${partA.id}`, { token: ownerToken })).json.data;
    const bAfter = (await env.request('GET', `/api/v1/catalog-items/${partB.id}`, { token: ownerToken })).json.data;
    expect(aAfter.stock_qty).toBe(20);
    expect(aAfter.cost_price).toBe(60000);
    expect(bAfter.stock_qty).toBe(10);
    expect(bAfter.cost_price).toBe(28000);

    const missing = await env.request(
      'GET',
      '/api/v1/stock-ins/11111111-1111-4111-8111-111111111111',
      { token: ownerToken },
    );
    expect(missing.status).toBe(404);
    expect(missing.json.error.code).toBe('NOT_FOUND');
  });

  it('handles Idempotency-Key replays and conflicts without double stock increment', async () => {
    const part = await createPart('SI-IDEM-001', 'Part Idempotency Stok Masuk');
    const body = {
      reference_no: 'SJ-IDEM-001',
      notes: 'Idempotency test',
      received_at: '2026-12-22T09:00:00Z',
      items: [{ catalog_item_id: part.id, quantity: 5, unit_cost: 10000 }],
    };

    const first = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      headers: { 'idempotency-key': 'si-idem-001' },
      body,
    });
    expect(first.status, JSON.stringify(first.json)).toBe(201);
    const receiptId = first.json.data.id;
    expect(first.json.data.total_quantity).toBe(5);

    const stockAfterFirst = (await findItemBySku('SI-IDEM-001')).stock_qty;
    expect(stockAfterFirst).toBe(5);

    const replay = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      headers: { 'idempotency-key': 'si-idem-001' },
      body,
    });
    expect(replay.status, JSON.stringify(replay.json)).toBe(200);
    expect(replay.json.data.id).toBe(receiptId);
    expect((await findItemBySku('SI-IDEM-001')).stock_qty).toBe(stockAfterFirst);

    const receiptsBefore = (
      await env.request('GET', '/api/v1/stock-ins?q=SJ-IDEM-001', { token: ownerToken })
    ).json.meta.total;
    expect(receiptsBefore).toBe(1);

    const conflict = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      headers: { 'idempotency-key': 'si-idem-001' },
      body: {
        ...body,
        items: [{ catalog_item_id: part.id, quantity: 8, unit_cost: 10000 }],
      },
    });
    expect(conflict.status).toBe(409);
    expect(conflict.json.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await findItemBySku('SI-IDEM-001')).stock_qty).toBe(stockAfterFirst);

    const differentKey = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      headers: { 'idempotency-key': 'si-idem-002' },
      body,
    });
    expect(differentKey.status, JSON.stringify(differentKey.json)).toBe(201);
    expect(differentKey.json.data.id).not.toBe(receiptId);
    expect((await findItemBySku('SI-IDEM-001')).stock_qty).toBe(stockAfterFirst + 5);

    const tooLong = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      headers: { 'idempotency-key': 'x'.repeat(65) },
      body,
    });
    expect(tooLong.status).toBe(400);
    expect(tooLong.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects duplicate catalog_item_id within one receipt', async () => {
    const part = await createPart('SI-DUP-A', 'Part Duplikat');
    const before = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });

    const response = await stockIn({
      items: [
        { catalog_item_id: part.id, quantity: 2, unit_cost: 10000 },
        { catalog_item_id: part.id, quantity: 3, unit_cost: 10000 },
      ],
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('VALIDATION_ERROR');
    expect(
      response.json.error.details.some((d: { field: string }) => d.field === 'items[1].catalog_item_id'),
    ).toBe(true);

    const after = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });
    expect(after.json.meta.total).toBe(before.json.meta.total);
    const unaffected = await findItemBySku('SI-DUP-A');
    expect(unaffected.stock_qty).toBe(0);
  });

  it('rolls back atomically when any row is invalid (service or missing item)', async () => {
    const partValid = await createPart('SI-ROLLBACK-A', 'Part Rollback Valid');
    const service = await findItemBySku('JSA-001');
    const before = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });

    const serviceResponse = await stockIn({
      reference_no: 'ROLLBACK-SERVICE',
      items: [
        { catalog_item_id: partValid.id, quantity: 5, unit_cost: 10000 },
        { catalog_item_id: service.id, quantity: 1 },
      ],
    });
    expect(serviceResponse.status).toBe(400);
    expect(serviceResponse.json.error.code).toBe('VALIDATION_ERROR');
    expect(
      serviceResponse.json.error.details.some(
        (d: { field: string }) => d.field === 'items[1].catalog_item_id',
      ),
    ).toBe(true);

    const missingResponse = await stockIn({
      reference_no: 'ROLLBACK-MISSING',
      items: [
        { catalog_item_id: partValid.id, quantity: 5, unit_cost: 10000 },
        { catalog_item_id: '11111111-1111-4111-8111-111111111111', quantity: 1 },
      ],
    });
    expect(missingResponse.status).toBe(400);
    expect(missingResponse.json.error.code).toBe('VALIDATION_ERROR');
    expect(
      missingResponse.json.error.details.some(
        (d: { field: string }) => d.field === 'items[1].catalog_item_id',
      ),
    ).toBe(true);

    const partAfter = await findItemBySku('SI-ROLLBACK-A');
    expect(partAfter.stock_qty).toBe(0);
    expect(partAfter.cost_price).toBeNull();

    const after = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });
    expect(after.json.meta.total).toBe(before.json.meta.total);
  });

  it('computes moving weighted average for a normal case', async () => {
    const part = await createPart('SI-AVG-NORMAL', 'Part Average Normal');
    const first = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 4, unit_cost: 62000 }],
    });
    expect(first.status).toBe(201);

    const second = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 20, unit_cost: 60000 }],
    });
    expect(second.status).toBe(201);
    expect(second.json.data.total_cost).toBe(1200000);
    expect(second.json.data.items[0]).toMatchObject({
      previous_stock_qty: 4,
      new_stock_qty: 24,
      previous_cost_price: 62000,
      new_cost_price: 60333,
      line_total: 1200000,
    });

    const after = await findItemBySku('SI-AVG-NORMAL');
    expect(after.stock_qty).toBe(24);
    expect(after.cost_price).toBe(60333);
  });

  it('uses the new purchase cost when previous stock is zero or negative', async () => {
    const part = await createPart('SI-AVG-ZERO', 'Part Average Stok Nol');
    const first = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 4, unit_cost: 62000 }],
    });
    expect(first.status).toBe(201);

    const sale = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [{ catalog_item_id: part.id, quantity: 4 }],
      },
    });
    expect(sale.status).toBe(201);

    const depleted = await findItemBySku('SI-AVG-ZERO');
    expect(depleted.stock_qty).toBe(0);
    expect(depleted.cost_price).toBe(62000);

    const second = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 5, unit_cost: 58000 }],
    });
    expect(second.status).toBe(201);
    expect(second.json.data.items[0]).toMatchObject({
      previous_stock_qty: 0,
      new_stock_qty: 5,
      previous_cost_price: 62000,
      new_cost_price: 58000,
    });

    const after = await findItemBySku('SI-AVG-ZERO');
    expect(after.stock_qty).toBe(5);
    expect(after.cost_price).toBe(58000);
  });

  it('uses the new purchase cost when previous cost is null', async () => {
    const part = await createPart('SI-AVG-NULL-HPP', 'Part Average HPP Null');
    const first = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 5 }],
    });
    expect(first.status).toBe(201);
    expect(first.json.data.total_cost).toBe(0);
    expect(first.json.data.items[0]).toMatchObject({
      unit_cost: null,
      line_total: null,
      previous_cost_price: null,
      new_cost_price: null,
    });

    const second = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 5, unit_cost: 40000 }],
    });
    expect(second.status).toBe(201);
    expect(second.json.data.items[0]).toMatchObject({
      previous_stock_qty: 5,
      new_stock_qty: 10,
      previous_cost_price: null,
      new_cost_price: 40000,
    });

    const after = await findItemBySku('SI-AVG-NULL-HPP');
    expect(after.stock_qty).toBe(10);
    expect(after.cost_price).toBe(40000);
  });

  it('leaves cost_price unchanged when unit_cost is null', async () => {
    const part = await createPart('SI-AVG-NOCOST', 'Part Average Tanpa Beli');
    const first = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 4, unit_cost: 10000 }],
    });
    expect(first.status).toBe(201);

    const second = await stockIn({
      items: [{ catalog_item_id: part.id, quantity: 2 }],
    });
    expect(second.status).toBe(201);
    expect(second.json.data.total_cost).toBe(0);
    expect(second.json.data.items[0]).toMatchObject({
      previous_stock_qty: 4,
      new_stock_qty: 6,
      unit_cost: null,
      line_total: null,
      previous_cost_price: 10000,
      new_cost_price: 10000,
    });

    const after = await findItemBySku('SI-AVG-NOCOST');
    expect(after.stock_qty).toBe(6);
    expect(after.cost_price).toBe(10000);
  });

  it('filters from/to inclusively using Asia/Jakarta day boundaries', async () => {
    const part = await createPart('SI-WIB-FILTER', 'Part Filter WIB');

    const first = await stockIn({
      reference_no: 'WIB-BOUNDARY-1',
      received_at: '2026-12-22T16:59:59Z',
      items: [{ catalog_item_id: part.id, quantity: 1, unit_cost: 1000 }],
    });
    expect(first.status).toBe(201);
    const second = await stockIn({
      reference_no: 'WIB-BOUNDARY-2',
      received_at: '2026-12-22T17:00:00Z',
      items: [{ catalog_item_id: part.id, quantity: 1, unit_cost: 1000 }],
    });
    expect(second.status).toBe(201);

    const day22 = await env.request(
      'GET',
      '/api/v1/stock-ins?from=2026-12-22&to=2026-12-22&q=WIB-BOUNDARY',
      { token: ownerToken },
    );
    expect(day22.status).toBe(200);
    expect(day22.json.meta.total).toBe(1);
    expect(day22.json.data[0].reference_no).toBe('WIB-BOUNDARY-1');

    const day23 = await env.request(
      'GET',
      '/api/v1/stock-ins?from=2026-12-23&to=2026-12-23&q=WIB-BOUNDARY',
      { token: ownerToken },
    );
    expect(day23.status).toBe(200);
    expect(day23.json.meta.total).toBe(1);
    expect(day23.json.data[0].reference_no).toBe('WIB-BOUNDARY-2');

    const both = await env.request(
      'GET',
      '/api/v1/stock-ins?from=2026-12-22&to=2026-12-23&q=WIB-BOUNDARY',
      { token: ownerToken },
    );
    expect(both.status).toBe(200);
    expect(both.json.meta.total).toBe(2);
    expect(both.json.data.map((r: { reference_no: string }) => r.reference_no).sort()).toEqual([
      'WIB-BOUNDARY-1',
      'WIB-BOUNDARY-2',
    ]);

    const invalidDate = await env.request('GET', '/api/v1/stock-ins?from=2026-13-40', {
      token: ownerToken,
    });
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('forbids kasir from listing, viewing, or creating stock-ins', async () => {
    const receipt = await env.request('GET', '/api/v1/stock-ins?limit=1', { token: ownerToken });
    const receiptId = receipt.json.data[0].id as string;
    const part = await findItemBySku('SI-MULTI-A');

    const list = await env.request('GET', '/api/v1/stock-ins', { token: kasirToken });
    expect(list.status).toBe(403);
    expect(list.json.error.code).toBe('FORBIDDEN');

    const detail = await env.request('GET', `/api/v1/stock-ins/${receiptId}`, {
      token: kasirToken,
    });
    expect(detail.status).toBe(403);
    expect(detail.json.error.code).toBe('FORBIDDEN');

    const create = await stockIn(
      { items: [{ catalog_item_id: part.id, quantity: 1, unit_cost: 1000 }] },
      kasirToken,
    );
    expect(create.status).toBe(403);
    expect(create.json.error.code).toBe('FORBIDDEN');
  });

  it('is idempotent when seed script runs twice', async () => {
    const before = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });
    const beforeTotal = before.json.meta.total;
    const transactionsBefore = await env.request('GET', '/api/v1/transactions?limit=100', {
      token: ownerToken,
    });
    const transactionTotal = transactionsBefore.json.meta.total;
    await seedDemo(env.database.db, env.services);
    const after = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });
    expect(after.json.meta.total).toBe(beforeTotal);
    const transactions = await env.request('GET', '/api/v1/transactions?limit=100', {
      token: ownerToken,
    });
    expect(transactions.json.meta.total).toBe(transactionTotal);
    expect(transactionTotal).toBeGreaterThanOrEqual(4);
    const oli = await findItemBySku('OLI-10W40-1L');
    expect(oli.stock_qty).toBe(4);
    expect(oli.cost_price).toBe(62000);
  });
});

describe('suppliers master data', () => {
  it('supports owner CRUD, uniqueness, filters, and rejects kasir', async () => {
    const kasirList = await env.request('GET', '/api/v1/suppliers', { token: kasirToken });
    expect(kasirList.status).toBe(403);
    const kasirCreate = await env.request('POST', '/api/v1/suppliers', {
      token: kasirToken,
      body: { name: 'Supplier Kasir' },
    });
    expect(kasirCreate.status).toBe(403);

    const created = await env.request('POST', '/api/v1/suppliers', {
      token: ownerToken,
      body: {
        name: '  PT Supplier Master  ',
        phone: ' 021-5550001 ',
        address: 'Jl. Supplier No. 1',
        notes: 'Catatan supplier',
      },
    });
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    const supplier = created.json.data;
    expect(supplier).toMatchObject({
      name: 'PT Supplier Master',
      phone: '021-5550001',
      address: 'Jl. Supplier No. 1',
      notes: 'Catatan supplier',
      is_active: true,
      receipts_count: 0,
    });

    const duplicate = await env.request('POST', '/api/v1/suppliers', {
      token: ownerToken,
      body: { name: 'pt supplier master' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json.error.code).toBe('DUPLICATE_SUPPLIER');

    const invalid = await env.request('POST', '/api/v1/suppliers', {
      token: ownerToken,
      body: { name: '   ' },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.json.error.code).toBe('VALIDATION_ERROR');

    const second = await createSupplier({ name: 'CV Supplier Kedua' });
    const patched = await env.request('PATCH', `/api/v1/suppliers/${second.id}`, {
      token: ownerToken,
      body: { is_active: false, notes: 'Nonaktif sementara' },
    });
    expect(patched.status).toBe(200);
    expect(patched.json.data).toMatchObject({ is_active: false, notes: 'Nonaktif sementara' });

    const activeOnly = await env.request(
      'GET',
      '/api/v1/suppliers?active=true&search=supplier&limit=100',
      { token: ownerToken },
    );
    expect(activeOnly.status).toBe(200);
    expect(activeOnly.json.data.every((row: { is_active: boolean }) => row.is_active)).toBe(true);
    expect(activeOnly.json.data.some((row: { id: string }) => row.id === second.id)).toBe(false);
    expect(activeOnly.json.data.some((row: { id: string }) => row.id === supplier.id)).toBe(true);

    const searchPhone = await env.request(
      'GET',
      '/api/v1/suppliers?search=5550001&active=true',
      { token: ownerToken },
    );
    expect(searchPhone.status).toBe(200);
    expect(searchPhone.json.data.map((row: { id: string }) => row.id)).toContain(supplier.id);

    const renameConflict = await env.request('PATCH', `/api/v1/suppliers/${second.id}`, {
      token: ownerToken,
      body: { name: 'PT SUPPLIER MASTER' },
    });
    expect(renameConflict.status).toBe(409);
    expect(renameConflict.json.error.code).toBe('DUPLICATE_SUPPLIER');

    const deleteUnused = await env.request('DELETE', `/api/v1/suppliers/${second.id}`, {
      token: ownerToken,
    });
    expect(deleteUnused.status).toBe(200);
    expect(deleteUnused.json.data).toEqual({ id: second.id, action: 'deleted', is_active: false });

    const deletedLookup = await env.request('GET', '/api/v1/suppliers?search=CV%20Supplier%20Kedua', {
      token: ownerToken,
    });
    expect(deletedLookup.json.meta.total).toBe(0);

    const missingPatch = await env.request(
      'PATCH',
      '/api/v1/suppliers/11111111-1111-4111-8111-111111111111',
      { token: ownerToken, body: { is_active: false } },
    );
    expect(missingPatch.status).toBe(404);
  });

  it('links supplier_id on stock-ins, validates active supplier, keeps snapshot, and soft-deactivates used supplier', async () => {
    const part = await createPart('SI-SUPPLIER-A', 'Part Supplier A');
    const supplier = await createSupplier({ name: 'PT Supplier Dipakai' });

    const withoutSupplier = await stockIn({
      reference_no: 'NO-SUPPLIER-001',
      items: [{ catalog_item_id: part.id, quantity: 1, unit_cost: 1000 }],
    });
    expect(withoutSupplier.status).toBe(201);
    expect(withoutSupplier.json.data).toMatchObject({
      supplier_id: null,
      supplier_name: null,
    });

    const withSupplier = await stockIn({
      supplier_id: supplier.id,
      reference_no: 'WITH-SUPPLIER-001',
      items: [{ catalog_item_id: part.id, quantity: 2, unit_cost: 2000 }],
    });
    expect(withSupplier.status).toBe(201);
    expect(withSupplier.json.data).toMatchObject({
      supplier_id: supplier.id,
      supplier_name: 'PT Supplier Dipakai',
    });

    const missingSupplier = await stockIn({
      supplier_id: '11111111-1111-4111-8111-111111111111',
      items: [{ catalog_item_id: part.id, quantity: 1 }],
    });
    expect(missingSupplier.status).toBe(400);
    expect(missingSupplier.json.error.code).toBe('VALIDATION_ERROR');
    expect(
      missingSupplier.json.error.details.some((d: { field: string }) => d.field === 'supplier_id'),
    ).toBe(true);

    const bySupplier = await env.request('GET', `/api/v1/stock-ins?supplier_id=${supplier.id}`, {
      token: ownerToken,
    });
    expect(bySupplier.status).toBe(200);
    expect(bySupplier.json.meta.total).toBe(1);
    expect(bySupplier.json.data[0].reference_no).toBe('WITH-SUPPLIER-001');

    const renamed = await env.request('PATCH', `/api/v1/suppliers/${supplier.id}`, {
      token: ownerToken,
      body: { name: 'PT Supplier Dipakai Rename' },
    });
    expect(renamed.status).toBe(200);
    expect(renamed.json.data.receipts_count).toBe(1);

    const receiptAfterRename = await env.request(
      'GET',
      `/api/v1/stock-ins/${withSupplier.json.data.id}`,
      { token: ownerToken },
    );
    expect(receiptAfterRename.json.data.supplier_name).toBe('PT Supplier Dipakai');

    const deactivated = await env.request('PATCH', `/api/v1/suppliers/${supplier.id}`, {
      token: ownerToken,
      body: { is_active: false },
    });
    expect(deactivated.status).toBe(200);
    expect(deactivated.json.data.is_active).toBe(false);

    const inactiveStockIn = await stockIn({
      supplier_id: supplier.id,
      items: [{ catalog_item_id: part.id, quantity: 1 }],
    });
    expect(inactiveStockIn.status).toBe(400);
    expect(inactiveStockIn.json.error.code).toBe('VALIDATION_ERROR');
    expect(
      inactiveStockIn.json.error.details.some((d: { field: string }) => d.field === 'supplier_id'),
    ).toBe(true);

    const deleteUsed = await env.request('DELETE', `/api/v1/suppliers/${supplier.id}`, {
      token: ownerToken,
    });
    expect(deleteUsed.status).toBe(200);
    expect(deleteUsed.json.data).toEqual({
      id: supplier.id,
      action: 'deactivated',
      is_active: false,
    });
    const listed = await env.request(
      'GET',
      `/api/v1/suppliers?search=PT%20Supplier%20Dipakai&active=false`,
      { token: ownerToken },
    );
    expect(listed.json.data.some((row: { id: string }) => row.id === supplier.id)).toBe(true);

    const receiptStillThere = await env.request(
      'GET',
      `/api/v1/stock-ins/${withSupplier.json.data.id}`,
      { token: ownerToken },
    );
    expect(receiptStillThere.status).toBe(200);
    expect(receiptStillThere.json.data.supplier_name).toBe('PT Supplier Dipakai');
  });
});
