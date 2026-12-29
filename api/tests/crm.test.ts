import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

async function findVehicleByPlate(plate: string, token = kasirToken) {
  const response = await env.request('GET', `/api/v1/vehicles?q=${encodeURIComponent(plate)}&limit=100`, {
    token,
  });
  return response.json.data.find((v: { plate_normalized: string }) => v.plate_normalized === plate);
}

async function findCatalogId(sku: string, token = ownerToken) {
  const response = await env.request('GET', `/api/v1/catalog-items?q=${encodeURIComponent(sku)}&limit=100`, {
    token,
  });
  return response.json.data.find((item: { sku: string }) => item.sku === sku) as { id: string; stock_qty: number };
}

describe('customers & vehicles', () => {
  it('creates customer with initial vehicle, normalizes plate/phone, and rejects duplicate plates', async () => {
    const created = await env.request('POST', '/api/v1/customers', {
      token: kasirToken,
      body: {
        name: 'Rina Kartika',
        phone: '+62 812-7777-8888',
        notes: 'Pelanggan baru',
        initial_vehicle: {
          plate_number: 'b 7777-qwe ',
          brand: 'Suzuki',
          model: 'Ertiga',
          year: 2023,
          color: 'Abu-abu',
          last_odometer_km: 12000,
        },
      },
    });
    expect(created.status).toBe(201);
    expect(created.json.data.vehicles).toHaveLength(1);
    expect(created.json.data.vehicles[0]).toMatchObject({
      plate_number: 'B 7777 QWE',
      plate_normalized: 'B7777QWE',
      brand: 'Suzuki',
      model: 'Ertiga',
    });

    const duplicate = await env.request('POST', '/api/v1/customers', {
      token: kasirToken,
      body: {
        name: 'Rina Duplikat',
        initial_vehicle: { plate_number: 'B7777 QWE', brand: 'Suzuki', model: 'Ertiga' },
      },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json.error.code).toBe('DUPLICATE_PLATE');

    const rollbackCheck = await env.request('GET', '/api/v1/customers?q=Rina%20Duplikat', {
      token: kasirToken,
    });
    expect(rollbackCheck.json.meta.total).toBe(0);

    const byPhone = await env.request('GET', '/api/v1/customers?q=081277778888', { token: kasirToken });
    expect(byPhone.json.meta.total).toBe(1);
    expect(byPhone.json.data[0].name).toBe('Rina Kartika');
    expect(byPhone.json.data[0].vehicles).toEqual([
      expect.objectContaining({ plate_number: 'B 7777 QWE', brand: 'Suzuki', model: 'Ertiga' }),
    ]);
  });

  it('supports 1 customer to N vehicles and quick search across plate/name/phone', async () => {
    const andiResponse = await env.request('GET', '/api/v1/customers?q=Andi%20Pratama', {
      token: kasirToken,
    });
    expect(andiResponse.json.meta.total).toBe(1);
    const andi = andiResponse.json.data[0];
    expect(andi.vehicles).toHaveLength(2);
    expect(andi.transaction_count).toBe(1);
    expect(andi.total_spent).toBe(485000);
    expect(andi.last_transaction_at).toBeTruthy();

    const byPlate = await env.request('GET', '/api/v1/customers?q=b1234abc', { token: kasirToken });
    expect(byPlate.json.data.some((c: { name: string }) => c.name === 'Andi Pratama')).toBe(true);

    const byPhone = await env.request('GET', '/api/v1/customers?q=081299887766', { token: kasirToken });
    expect(byPhone.json.data.some((c: { name: string }) => c.name === 'Andi Pratama')).toBe(true);

    const detail = await env.request('GET', `/api/v1/customers/${andi.id}`, { token: kasirToken });
    expect(detail.status).toBe(200);
    expect(detail.json.data.vehicles).toHaveLength(2);
    expect(detail.json.data.total_spent).toBe(485000);
    expect(detail.json.data.vehicles[0]).toHaveProperty('plate_normalized');
    expect(detail.json.data.vehicles[0]).toHaveProperty('notes');

    const addedVehicle = await env.request('POST', '/api/v1/vehicles', {
      token: kasirToken,
      body: {
        customer_id: andi.id,
        plate_number: 'b 8888 zzz',
        brand: 'Toyota',
        model: 'Yaris',
        year: 2019,
        color: 'Merah',
        last_odometer_km: 61000,
        notes: 'Mobil ketiga',
      },
    });
    expect(addedVehicle.status).toBe(201);
    expect(addedVehicle.json.data).toMatchObject({
      plate_number: 'B 8888 ZZZ',
      plate_normalized: 'B8888ZZZ',
      customer: { id: andi.id, name: 'Andi Pratama' },
    });

    const vehicleDetail = await env.request('GET', `/api/v1/vehicles/${addedVehicle.json.data.id}`, {
      token: kasirToken,
    });
    expect(vehicleDetail.status).toBe(200);
    expect(vehicleDetail.json.data.customer.name).toBe('Andi Pratama');

    const searchPlate = await env.request('GET', '/api/v1/vehicles?q=b8888zzz', { token: kasirToken });
    expect(searchPlate.json.data.some((v: { plate_normalized: string }) => v.plate_normalized === 'B8888ZZZ')).toBe(true);

    const searchBrand = await env.request('GET', '/api/v1/vehicles?q=Yaris', { token: kasirToken });
    expect(searchBrand.json.data.some((v: { model: string }) => v.model === 'Yaris')).toBe(true);

    const searchOwner = await env.request('GET', '/api/v1/vehicles?q=Andi%20Pratama', {
      token: kasirToken,
    });
    expect(searchOwner.json.meta.total).toBe(3);

    const searchPhone = await env.request('GET', '/api/v1/vehicles?q=081299887766', {
      token: kasirToken,
    });
    expect(searchPhone.json.meta.total).toBe(3);

    const searchInternationalPhone = await env.request(
      'GET',
      '/api/v1/vehicles?q=' + encodeURIComponent('+62 812-9988-7766'),
      { token: kasirToken },
    );
    expect(searchInternationalPhone.json.meta.total).toBe(3);

    const searchCustomerIntlPhone = await env.request(
      'GET',
      '/api/v1/customers?q=' + encodeURIComponent('+62 812-9988-7766'),
      { token: kasirToken },
    );
    expect(searchCustomerIntlPhone.json.meta.total).toBe(1);
    expect(searchCustomerIntlPhone.json.data[0].name).toBe('Andi Pratama');

    const byCustomer = await env.request('GET', `/api/v1/vehicles?customer_id=${andi.id}`, {
      token: kasirToken,
    });
    expect(byCustomer.json.meta.total).toBe(3);
  });

  it('validates customer existence and duplicates on vehicle create/update', async () => {
    const badCustomer = await env.request('POST', '/api/v1/vehicles', {
      token: kasirToken,
      body: {
        customer_id: '11111111-1111-4111-8111-111111111111',
        plate_number: 'B 0001 AAA',
        brand: 'Honda',
        model: 'Jazz',
      },
    });
    expect(badCustomer.status).toBe(400);
    expect(badCustomer.json.error.code).toBe('VALIDATION_ERROR');
    expect(badCustomer.json.error.details[0].field).toBe('customer_id');

    const vehicle = await findVehicleByPlate('B7777QWE');
    const duplicate = await env.request('PATCH', `/api/v1/vehicles/${vehicle.id}`, {
      token: kasirToken,
      body: { plate_number: 'B 1234 ABC' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json.error.code).toBe('DUPLICATE_PLATE');

    const updated = await env.request('PATCH', `/api/v1/vehicles/${vehicle.id}`, {
      token: kasirToken,
      body: { color: 'Hitam', last_odometer_km: 12500, plate_number: 'b7777 qwe' },
    });
    expect(updated.status).toBe(200);
    expect(updated.json.data).toMatchObject({
      color: 'Hitam',
      last_odometer_km: 12500,
      plate_normalized: 'B7777QWE',
    });

    const missing = await env.request('GET', '/api/v1/customers/11111111-1111-4111-8111-111111111111', {
      token: kasirToken,
    });
    expect(missing.status).toBe(404);
  });

  it('returns vehicle history with completed-only summary and includes voided by default', async () => {
    const vehicle = await findVehicleByPlate('B1234ABC');
    expect(vehicle).toBeTruthy();

    const history = await env.request('GET', `/api/v1/vehicles/${vehicle.id}/history`, {
      token: kasirToken,
    });
    expect(history.status).toBe(200);
    expect(history.json.data.vehicle).toMatchObject({
      plate_number: 'B 1234 ABC',
      customer: { name: 'Andi Pratama' },
    });
    expect(history.json.data.summary.total_visits).toBe(1);
    expect(history.json.data.summary.total_spent).toBe(485000);
    expect(history.json.data.summary.last_visit_at).toBeTruthy();
    expect(history.json.data.transactions).toHaveLength(1);
    expect(history.json.data.transactions[0].items).toHaveLength(3);
    expect(history.json.data.transactions[0].items.map((i: { item_name: string }) => i.item_name)).toEqual([
      'Jasa Ganti Oli & Cek Rem',
      'Oli Mesin 10W-40 1L',
      'Filter Oli Avanza/Xenia',
    ]);

    const jasaKampas = await findCatalogId('JSA-003');
    const kampas = await findCatalogId('KMP-RM-DPN');
    const created = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      headers: { 'idempotency-key': 'crm-history-void-01' },
      body: {
        vehicle_id: vehicle.id,
        odometer_km: 50000,
        payment_method: 'cash',
        paid_amount: 300000,
        notes: 'Ganti kampas rem depan.',
        items: [
          { catalog_item_id: jasaKampas.id, quantity: 1 },
          { catalog_item_id: kampas.id, quantity: 1 },
        ],
      },
    });
    expect(created.status).toBe(201);
    expect(created.json.data.customer_id).toBe(vehicle.customer_id);

    const voided = await env.request('POST', `/api/v1/transactions/${created.json.data.id}/void`, {
      token: kasirToken,
      body: { void_reason: 'Salah input pelanggan' },
    });
    expect(voided.status).toBe(200);
    expect(voided.json.data.restocked_items_count).toBe(1);

    const historyAfter = await env.request('GET', `/api/v1/vehicles/${vehicle.id}/history`, {
      token: kasirToken,
    });
    expect(historyAfter.json.data.summary.total_visits).toBe(1);
    expect(historyAfter.json.data.summary.total_spent).toBe(485000);
    expect(historyAfter.json.data.transactions).toHaveLength(2);
    expect(historyAfter.json.data.transactions.map((t: { status: string }) => t.status)).toEqual([
      'voided',
      'completed',
    ]);
    expect(historyAfter.json.data.transactions[0].void_reason).toBe('Salah input pelanggan');
    expect(historyAfter.json.data.vehicle.last_odometer_km).toBe(50000);

    const withoutVoided = await env.request(
      'GET',
      `/api/v1/vehicles/${vehicle.id}/history?include_voided=false`,
      { token: kasirToken },
    );
    expect(withoutVoided.json.data.transactions).toHaveLength(1);
    expect(withoutVoided.json.meta.total).toBe(1);

    const paged = await env.request(
      'GET',
      `/api/v1/vehicles/${vehicle.id}/history?page=2&limit=1`,
      { token: kasirToken },
    );
    expect(paged.status).toBe(200);
    expect(paged.json.data.transactions).toHaveLength(1);
    expect(paged.json.meta).toMatchObject({ page: 2, limit: 1, total: 2, total_pages: 2 });

    const customerAfterVoid = await env.request('GET', `/api/v1/customers/${vehicle.customer_id}`, {
      token: kasirToken,
    });
    expect(customerAfterVoid.json.data.total_spent).toBe(485000);

    const missing = await env.request(
      'GET',
      '/api/v1/vehicles/11111111-1111-4111-8111-111111111111/history',
      { token: kasirToken },
    );
    expect(missing.status).toBe(404);
  });
});
