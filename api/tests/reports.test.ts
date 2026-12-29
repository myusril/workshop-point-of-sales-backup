import { inflateSync } from 'node:zlib';
import { eq } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { transactions } from '../src/modules/pos/schema';
import { todayWib } from '../src/lib/time';
import { startTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
let ownerToken: string;
let kasirToken: string;
let today: string;

function extractPdfText(pdf: Buffer): string {
  const raw = pdf.toString('latin1');
  const chunks: string[] = [];
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const decodeStream = (content: string): string => {
    const parts = content.match(/<[0-9A-Fa-f]+>|\([^)]*\)/g) ?? [];
    return parts
      .map((part) => {
        if (part.startsWith('<')) return Buffer.from(part.slice(1, -1), 'hex').toString('latin1');
        return part.slice(1, -1);
      })
      .join('');
  };
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(raw)) !== null) {
    const payload = Buffer.from(match[1], 'latin1');
    try {
      chunks.push(decodeStream(inflateSync(payload).toString('latin1')));
    } catch {
      chunks.push(match[1]);
    }
  }
  return chunks.join('\n');
}

async function findCatalog(sku: string) {
  const response = await env.request('GET', `/api/v1/catalog-items?q=${encodeURIComponent(sku)}&limit=100`, {
    token: ownerToken,
  });
  return response.json.data.find((item: { sku: string }) => item.sku === sku) as { id: string };
}

beforeAll(async () => {
  env = await startTestEnv();
  await env.seed();
  ownerToken = (await env.login('owner', 'owner12345')).token;
  kasirToken = (await env.login('kasir1', 'kasir12345')).token;
  today = todayWib();
});

afterAll(async () => {
  await env.close();
});

describe('reports', () => {
  it('computes dashboard metrics and low-stock alerts from completed transactions', async () => {
    const dashboard = await env.request('GET', '/api/v1/reports/dashboard', { token: ownerToken });
    expect(dashboard.status).toBe(200);
    expect(dashboard.json.data).toMatchObject({
      today_revenue: 1185000,
      today_transactions_count: 4,
      today_estimated_gross_profit: 232000,
      low_stock_count: 2,
    });
    expect(dashboard.json.data.low_stock_items.map((item: { name: string }) => item.name).sort()).toEqual([
      'Busi Iridium',
      'Oli Mesin 10W-40 1L',
    ]);
    expect(dashboard.json.data.low_stock_items[0]).toHaveProperty('stock_qty');
    expect(dashboard.json.data.low_stock_items[0]).toHaveProperty('min_stock');
    expect(dashboard.json.data.low_stock_items[0]).toHaveProperty('unit');
    expect(dashboard.json.data.recent_transactions).toHaveLength(4);
    expect(dashboard.json.data.recent_transactions[0]).toMatchObject({
      total_amount: 150000,
      payment_method: 'cash',
      status: 'completed',
      customer_name: 'Siti Rahma',
    });
    expect(dashboard.json.data.recent_transactions[0]).toHaveProperty('invoice_number');
    expect(dashboard.json.data.recent_transactions[0]).toHaveProperty('transacted_at');

    const explicitToday = await env.request('GET', `/api/v1/reports/dashboard?date=${today}`, {
      token: ownerToken,
    });
    expect(explicitToday.json.data.today_revenue).toBe(1185000);

    const future = await env.request('GET', '/api/v1/reports/dashboard?date=2099-01-01', {
      token: ownerToken,
    });
    expect(future.status).toBe(200);
    expect(future.json.data).toMatchObject({
      today_revenue: 0,
      today_transactions_count: 0,
      today_estimated_gross_profit: 0,
    });
    expect(future.json.data.recent_transactions).toHaveLength(4);

    const badDate = await env.request('GET', '/api/v1/reports/dashboard?date=2026-13-40', {
      token: ownerToken,
    });
    expect(badDate.status).toBe(400);
    expect(badDate.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('computes the locked sales & gross-profit formulas for the period', async () => {
    const report = await env.request(
      'GET',
      `/api/v1/reports/sales?from=${today}&to=${today}`,
      { token: ownerToken },
    );
    expect(report.status).toBe(200);
    expect(report.json.data.period).toEqual({
      from: today,
      to: today,
      timezone: 'Asia/Jakarta',
    });
    expect(report.json.data.summary).toEqual({
      total_subtotal: 1185000,
      total_discount: 0,
      total_tax: 0,
      total_revenue: 1185000,
      completed_transactions: 4,
      voided_transactions: 0,
      average_ticket: 296250,
      total_recorded_cogs: 553000,
      estimated_gross_profit: 232000,
      items_without_cost_count: 3,
      total_rounding_adjustment: 0,
    });
    expect(report.json.data.by_payment_method).toEqual([
      { method: 'cash', transactions: 3, total_amount: 700000, rounding_adjustment: 0 },
      { method: 'qris', transactions: 1, total_amount: 485000, rounding_adjustment: 0 },
      { method: 'transfer', transactions: 0, total_amount: 0, rounding_adjustment: 0 },
      { method: 'card', transactions: 0, total_amount: 0, rounding_adjustment: 0 },
    ]);
    expect(report.json.data.daily_trend).toEqual([
      { date: today, transactions: 4, revenue: 1185000 },
    ]);
    expect(report.json.data.top_services[0]).toMatchObject({
      name: 'Servis Berkala Ringan',
      quantity_sold: 2,
      revenue: 300000,
    });
    expect(report.json.data.top_services).toHaveLength(2);
    expect(report.json.data.top_parts[0]).toMatchObject({
      name: 'Oli Mesin 10W-40 1L',
      quantity_sold: 6,
      revenue: 510000,
    });
    expect(report.json.data.top_parts).toHaveLength(4);
  });

  it('excludes voided transactions from revenue, profit and item metrics', async () => {
    const jasa = await findCatalog('JSA-003');
    const kampas = await findCatalog('KMP-RM-DPN');

    const toVoid = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'cash',
        paid_amount: 250000,
        items: [
          { catalog_item_id: jasa.id, quantity: 1 },
          { catalog_item_id: kampas.id, quantity: 1 },
        ],
      },
    });
    expect(toVoid.status).toBe(201);
    const voided = await env.request('POST', `/api/v1/transactions/${toVoid.json.data.id}/void`, {
      token: kasirToken,
      body: { void_reason: 'Dibatalkan untuk uji laporan' },
    });
    expect(voided.status).toBe(200);

    const completed = await env.request('POST', '/api/v1/transactions', {
      token: kasirToken,
      body: {
        payment_method: 'qris',
        items: [{ catalog_item_id: jasa.id, quantity: 1 }],
      },
    });
    expect(completed.status).toBe(201);

    const report = await env.request(
      'GET',
      `/api/v1/reports/sales?from=${today}&to=${today}`,
      { token: ownerToken },
    );
    expect(report.json.data.summary).toEqual({
      total_subtotal: 1265000,
      total_discount: 0,
      total_tax: 0,
      total_revenue: 1265000,
      completed_transactions: 5,
      voided_transactions: 1,
      average_ticket: 253000,
      total_recorded_cogs: 553000,
      estimated_gross_profit: 232000,
      items_without_cost_count: 4,
      total_rounding_adjustment: 0,
    });
    expect(report.json.data.by_payment_method).toEqual([
      { method: 'cash', transactions: 3, total_amount: 700000, rounding_adjustment: 0 },
      { method: 'qris', transactions: 2, total_amount: 565000, rounding_adjustment: 0 },
      { method: 'transfer', transactions: 0, total_amount: 0, rounding_adjustment: 0 },
      { method: 'card', transactions: 0, total_amount: 0, rounding_adjustment: 0 },
    ]);
    expect(report.json.data.daily_trend).toEqual([
      { date: today, transactions: 5, revenue: 1265000 },
    ]);
    const topService = report.json.data.top_services.find(
      (row: { catalog_item_id: string }) => row.catalog_item_id === jasa.id,
    );
    expect(topService).toMatchObject({ quantity_sold: 1, revenue: 80000 });
    const topPart = report.json.data.top_parts.find(
      (row: { catalog_item_id: string }) => row.catalog_item_id === kampas.id,
    );
    expect(topPart).toMatchObject({ quantity_sold: 1, revenue: 120000 });

    const dashboard = await env.request('GET', '/api/v1/reports/dashboard', { token: ownerToken });
    expect(dashboard.json.data).toMatchObject({
      today_revenue: 1265000,
      today_transactions_count: 5,
      today_estimated_gross_profit: 232000,
    });
  });

  it('uses inclusive Asia/Jakarta (WIB) day boundaries', async () => {
    const jasa = await findCatalog('JSA-002');
    const createAt = async () => {
      const response = await env.request('POST', '/api/v1/transactions', {
        token: kasirToken,
        body: { payment_method: 'qris', items: [{ catalog_item_id: jasa.id, quantity: 1 }] },
      });
      expect(response.status).toBe(201);
      return response.json.data.id as string;
    };
    const beforeMidnightId = await createAt();
    const atMidnightId = await createAt();

    await env.database.db
      .update(transactions)
      .set({ transactedAt: new Date('2026-12-21T16:59:59.999Z') })
      .where(eq(transactions.id, beforeMidnightId));
    await env.database.db
      .update(transactions)
      .set({ transactedAt: new Date('2026-12-21T17:00:00.000Z') })
      .where(eq(transactions.id, atMidnightId));

    const day21 = await env.request('GET', '/api/v1/reports/sales?from=2026-12-21&to=2026-12-21', {
      token: ownerToken,
    });
    expect(day21.status).toBe(200);
    expect(day21.json.data.summary.completed_transactions).toBe(1);
    expect(day21.json.data.summary.total_revenue).toBe(100000);
    expect(day21.json.data.daily_trend).toEqual([
      { date: '2026-12-21', transactions: 1, revenue: 100000 },
    ]);

    const day22 = await env.request('GET', '/api/v1/reports/sales?from=2026-12-22&to=2026-12-22', {
      token: ownerToken,
    });
    expect(day22.json.data.summary.completed_transactions).toBe(1);
    expect(day22.json.data.summary.total_revenue).toBe(100000);
    expect(day22.json.data.daily_trend).toEqual([
      { date: '2026-12-22', transactions: 1, revenue: 100000 },
    ]);

    const dashboard22 = await env.request('GET', '/api/v1/reports/dashboard?date=2026-12-22', {
      token: ownerToken,
    });
    expect(dashboard22.json.data).toMatchObject({
      today_revenue: 100000,
      today_transactions_count: 1,
      today_estimated_gross_profit: 0,
    });

    const range = await env.request('GET', '/api/v1/reports/sales?from=2026-12-21&to=2026-12-22', {
      token: ownerToken,
    });
    expect(range.json.data.summary.completed_transactions).toBe(2);
    expect(range.json.data.summary.total_revenue).toBe(200000);

    const invalidRange = await env.request('GET', '/api/v1/reports/sales?from=2026-12-22&to=2026-12-21', {
      token: ownerToken,
    });
    expect(invalidRange.status).toBe(400);
    expect(invalidRange.json.error.code).toBe('VALIDATION_ERROR');

    const missing = await env.request('GET', '/api/v1/reports/sales?from=2026-12-22', {
      token: ownerToken,
    });
    expect(missing.status).toBe(400);
    expect(missing.json.error.code).toBe('VALIDATION_ERROR');
  });

  it('exports sales report as valid Excel (.xlsx) and A4 PDF, without CSV', async () => {
    const query = `from=${today}&to=${today}`;
    const xlsx = await env.requestRaw('GET', `/api/v1/reports/sales/export/xlsx?${query}`, {
      token: ownerToken,
    });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers.get('content-type')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(xlsx.headers.get('content-disposition')).toBe(
      `attachment; filename="laporan-penjualan-${today}_${today}.xlsx"`,
    );
    expect(xlsx.body.subarray(0, 2).toString('latin1')).toBe('PK');

    const workbook = new ExcelJS.Workbook();
    type ExcelLoadInput = Parameters<ExcelJS.Workbook['xlsx']['load']>[0];
    const xlsxPayload = xlsx.body.buffer.slice(
      xlsx.body.byteOffset,
      xlsx.body.byteOffset + xlsx.body.byteLength,
    );
    await workbook.xlsx.load(xlsxPayload as unknown as ExcelLoadInput);
    const sheet = workbook.getWorksheet('Laporan Penjualan');
    expect(sheet).toBeDefined();
    expect(sheet?.getCell('A1').value).toBe('AutoPOS Bengkel Mobil');
    expect(sheet?.getCell('A3').value).toBe('LAPORAN PENJUALAN & ESTIMASI LABA KOTOR');
    const texts: string[] = [];
    let hasRupiahFormat = false;
    let hasBoldTotal = false;
    sheet?.eachRow((row) => {
      const first = row.getCell(1);
      if (first.value === 'TOTAL' && first.font?.bold) hasBoldTotal = true;
      row.eachCell((cell) => {
        if (typeof cell.value === 'string') texts.push(cell.value);
        if (cell.numFmt === '"Rp" #,##0') hasRupiahFormat = true;
      });
    });
    expect(texts).toEqual(
      expect.arrayContaining(['METODE', 'TANGGAL', 'JASA', 'SPAREPART', 'TOTAL', 'SUBTOTAL TOP 5']),
    );
    expect(texts.some((text) => text.includes('Total keseluruhan omzet jasa periode'))).toBe(true);
    expect(texts.some((text) => text.includes('Periode:'))).toBe(true);
    expect(hasRupiahFormat).toBe(true);
    expect(hasBoldTotal).toBe(true);

    const pdf = await env.requestRaw('GET', `/api/v1/reports/sales/export/pdf?${query}`, {
      token: ownerToken,
    });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('content-disposition')).toBe(
      `attachment; filename="laporan-penjualan-${today}_${today}.pdf"`,
    );
    const pdfText = pdf.body.toString('latin1');
    expect(pdfText.startsWith('%PDF-')).toBe(true);
    expect(pdfText).toContain('/Type /Page');
    expect(pdfText).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(pdf.body.length).toBeGreaterThan(2000);
    const pdfContent = extractPdfText(pdf.body);
    expect(pdfContent).toContain('HPP Tercatat');
    expect(pdfContent.match(/Transaksi void/gi)).toHaveLength(1);

    const emptyRange = await env.requestRaw(
      'GET',
      '/api/v1/reports/sales/export/pdf?from=2020-01-01&to=2020-01-02',
      { token: ownerToken },
    );
    expect(emptyRange.status).toBe(200);
    expect(emptyRange.body.toString('latin1').startsWith('%PDF-')).toBe(true);

    const forbidden = await env.requestRaw('GET', `/api/v1/reports/sales/export/xlsx?${query}`, {
      token: kasirToken,
    });
    expect(forbidden.status).toBe(403);

    const unauthorized = await env.requestRaw('GET', `/api/v1/reports/sales/export/pdf?${query}`);
    expect(unauthorized.status).toBe(401);

    const badRange = await env.requestRaw(
      'GET',
      '/api/v1/reports/sales/export/xlsx?from=2026-12-22&to=2026-12-21',
      { token: ownerToken },
    );
    expect(badRange.status).toBe(400);

    const csv = await env.request('GET', `/api/v1/reports/sales/export/csv?${query}`, {
      token: ownerToken,
    });
    expect(csv.status).toBe(404);
  });
});
