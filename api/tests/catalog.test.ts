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
  it('applies type defaults and validates category/SKU', async () => {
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
        cost_price: 7000,
        min_stock: 4,
      },
    });
    expect(partItem.status).toBe(201);
    expect(partItem.json.data).toMatchObject({
      type: 'part',
      unit: 'pcs',
      stock_qty: 0,
      min_stock: 4,
      is_low_stock: true,
    });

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

    const stockInResponse = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: { catalog_item_id: part.id, quantity: 3_000_000_000 },
    });
    expect(stockInResponse.status).toBe(400);
    expect(stockInResponse.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('does not allow changing type or stock_qty via PATCH', async () => {
    const item = await findItemBySku('TEST-PART-01');
    const response = await env.request('PATCH', `/api/v1/catalog-items/${item.id}`, {
      token: ownerToken,
      body: { stock_qty: 500, type: 'service', name: 'Part Test Update', min_stock: 2 },
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('VALIDATION_ERROR');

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

describe('stock-in entries', () => {
  it('increments stock atomically and optionally updates cost_price', async () => {
    const item = await findItemBySku('TEST-PART-01');
    const before = item.stock_qty as number;

    const stockIn = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: {
        catalog_item_id: item.id,
        quantity: 7,
        unit_cost: 6500,
        update_cost_price: true,
        supplier_name: 'PT Test Supplier',
        reference_no: 'REF-TEST-01',
        notes: 'Restok test',
      },
    });
    expect(stockIn.status).toBe(201);
    expect(stockIn.json.data.entry).toMatchObject({
      catalog_item_id: item.id,
      quantity: 7,
      unit_cost: 6500,
      supplier_name: 'PT Test Supplier',
      reference_no: 'REF-TEST-01',
    });
    expect(stockIn.json.data.updated_stock_qty).toBe(before + 7);

    const detail = await env.request('GET', `/api/v1/catalog-items/${item.id}`, {
      token: ownerToken,
    });
    expect(detail.json.data.stock_qty).toBe(before + 7);
    expect(detail.json.data.cost_price).toBe(6500);

    const list = await env.request('GET', '/api/v1/stock-ins?catalog_item_id=' + item.id, {
      token: ownerToken,
    });
    expect(list.status).toBe(200);
    expect(list.json.meta.total).toBe(1);
    expect(list.json.data[0]).toMatchObject({
      item_name: 'Part Test Update',
      item_sku: 'TEST-PART-01',
      created_by_name: 'Pemilik Bengkel',
    });
  });

  it('rejects stock-in for services, missing items, and non-positive quantity', async () => {
    const service = await findItemBySku('JSA-001');
    const serviceResponse = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: { catalog_item_id: service.id, quantity: 5 },
    });
    expect(serviceResponse.status).toBe(400);
    expect(serviceResponse.json.error.code).toBe('VALIDATION_ERROR');
    expect(serviceResponse.json.error.details[0].field).toBe('catalog_item_id');

    const missing = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: { catalog_item_id: '11111111-1111-4111-8111-111111111111', quantity: 5 },
    });
    expect(missing.status).toBe(404);
    expect(missing.json.error.code).toBe('NOT_FOUND');

    const zeroQty = await env.request('POST', '/api/v1/stock-ins', {
      token: ownerToken,
      body: { catalog_item_id: service.id, quantity: 0 },
    });
    expect(zeroQty.status).toBe(400);
    expect(zeroQty.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('is idempotent when seed script runs twice', async () => {
    const before = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });
    const beforeTotal = before.json.meta.total;
    await seedDemo(env.database.db, env.services);
    const after = await env.request('GET', '/api/v1/stock-ins?limit=100', { token: ownerToken });
    expect(after.json.meta.total).toBe(beforeTotal);
    const transactions = await env.request('GET', '/api/v1/transactions?limit=100', {
      token: ownerToken,
    });
    expect(transactions.json.meta.total).toBe(4);
    const oli = await findItemBySku('OLI-10W40-1L');
    expect(oli.stock_qty).toBe(4);
  });
});
