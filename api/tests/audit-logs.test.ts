import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
let ownerToken: string;
let ownerId: string;
let kasirToken: string;
let adminToken: string;
let adminId: string;
let adminRoleId: string;

const ADMIN_TEST_VALUE = 'password123';
const NEW_TEST_VALUE = 'newpassword123';

async function waitForOk(method: string, url: string, token: string, body?: unknown) {
  const response = await env.request(method, url, { token, body });
  expect(response.status, `${method} ${url}: ${JSON.stringify(response.json)}`).toBe(200);
  return response;
}

async function fetchAllAuditLogs(token: string) {
  const items: any[] = [];
  let page = 1;
  for (let i = 0; i < 20; i += 1) {
    const response = await env.request('GET', `/api/v1/audit-logs?limit=100&page=${page}`, {
      token,
    });
    expect(response.status).toBe(200);
    items.push(...response.json.data);
    if (page >= response.json.meta.total_pages) break;
    page += 1;
  }
  return items;
}

function collectSensitiveKeys(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => collectSensitiveKeys(item, `${path}[${index}]`));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => {
      const flagged =
        /(password|passwd|pwd|hash|token|secret|authorization|api[_-]?key|credential)/i.test(
          key,
        )
          ? [`${path}.${key}`]
          : [];
      return [...flagged, ...collectSensitiveKeys(child, `${path}.${key}`)];
    });
  }
  return [];
}

beforeAll(async () => {
  env = await startTestEnv();
  await env.seed();
  ownerToken = (await env.login('owner', 'owner12345')).token;
  kasirToken = (await env.login('kasir1', 'kasir12345')).token;
  const ownerMe = await env.request('GET', '/api/v1/auth/me', { token: ownerToken });
  ownerId = ownerMe.json.data.id as string;

  const rolesResponse = await env.request('GET', '/api/v1/roles', { token: ownerToken });
  adminRoleId = (rolesResponse.json.data as Array<{ id: string; code: string }>).find(
    (role) => role.code === 'admin',
  )!.id;

  const grantAdminAuditLogs = await env.request('PUT', `/api/v1/roles/${adminRoleId}/permissions`, {
    token: ownerToken,
    body: { permissions: [{ module: 'audit_logs', view: true }] },
  });
  expect(grantAdminAuditLogs.status).toBe(200);

  const adminUser = await env.request('POST', '/api/v1/users', {
    token: ownerToken,
    body: {
      name: 'Admin Audit',
      username: 'admin_audit',
      password: ADMIN_TEST_VALUE,
      role: 'admin',
    },
  });
  expect(adminUser.status).toBe(201);
  adminId = adminUser.json.data.id as string;
  adminToken = (await env.login('admin_audit', ADMIN_TEST_VALUE)).token;
});

afterAll(async () => {
  await env.close();
});

describe('GET /audit-logs & RBAC audit_logs.read', () => {
  it('returns 403 without audit_logs.read and 200 for Owner & granted Admin', async () => {
    const kasirDenied = await env.request('GET', '/api/v1/audit-logs', { token: kasirToken });
    expect(kasirDenied.status).toBe(403);
    expect(kasirDenied.json.error.code).toBe('FORBIDDEN');

    const kasirActorsDenied = await env.request('GET', '/api/v1/audit-logs/actors', {
      token: kasirToken,
    });
    expect(kasirActorsDenied.status).toBe(403);

    const kasirOptionsDenied = await env.request('GET', '/api/v1/audit-logs/options', {
      token: kasirToken,
    });
    expect(kasirOptionsDenied.status).toBe(403);

    const unauth = await env.request('GET', '/api/v1/audit-logs');
    expect(unauth.status).toBe(401);

    const ownerAllowed = await env.request('GET', '/api/v1/audit-logs', { token: ownerToken });
    expect(ownerAllowed.status).toBe(200);
    expect(Array.isArray(ownerAllowed.json.data)).toBe(true);
    expect(ownerAllowed.json.data.length).toBeGreaterThan(0);

    const adminMatrix = await env.request(
      'GET',
      `/api/v1/roles/${adminRoleId}/permissions`,
      { token: ownerToken },
    );
    expect(adminMatrix.status).toBe(200);
    const auditModule = adminMatrix.json.data.modules.find(
      (item: { module: string }) => item.module === 'audit_logs',
    );
    expect(auditModule).toMatchObject({
      label: 'Lihat Log Aktivitas',
      locked: false,
      permissions: { view: true, create: false, update: false, delete: false },
    });

    const adminAllowed = await env.request('GET', '/api/v1/audit-logs', { token: adminToken });
    expect(adminAllowed.status).toBe(200);
    const adminActorsAllowed = await env.request('GET', '/api/v1/audit-logs/actors', {
      token: adminToken,
    });
    expect(adminActorsAllowed.status).toBe(200);
    const adminOptionsAllowed = await env.request('GET', '/api/v1/audit-logs/options', {
      token: adminToken,
    });
    expect(adminOptionsAllowed.status).toBe(200);
  });

  it('records critical actions with human-readable summaries, before/after, and joins actor info', async () => {
    await waitForOk('PATCH', '/api/v1/settings', ownerToken, { workshop_name: 'Bengkel Audit' });

    const catalogList = await env.request('GET', '/api/v1/catalog-items?q=Oli%20Mesin', {
      token: ownerToken,
    });
    const oli = catalogList.json.data.find((item: { name: string }) =>
      item.name.includes('Oli Mesin 10W-40 1L'),
    );
    expect(oli).toBeTruthy();
    const oldPrice = oli.sell_price as number;
    const newPrice = oldPrice + 5000;
    await waitForOk('PATCH', `/api/v1/catalog-items/${oli.id}`, ownerToken, {
      sell_price: newPrice,
    });

    const transactions = await env.request('GET', '/api/v1/transactions?status=completed', {
      token: ownerToken,
    });
    expect(transactions.status).toBe(200);
    const targetTx = transactions.json.data[0] as { id: string; invoice_number: string };
    expect(targetTx).toBeTruthy();
    await waitForOk('POST', `/api/v1/transactions/${targetTx.id}/void`, ownerToken, {
      void_reason: 'Salah input kasir',
    });

    const adminCategory = await env.request('POST', '/api/v1/categories', {
      token: adminToken,
      body: { name: `Kategori Audit ${Date.now()}`, type: 'both' },
    });
    expect(adminCategory.status).toBe(201);

    const createdUser = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Pengguna Audit',
        username: 'pengguna_audit',
        password: ADMIN_TEST_VALUE,
        role: 'kasir',
      },
    });
    expect(createdUser.status).toBe(201);
    const auditUserId = createdUser.json.data.id as string;
    const auditUserSession = await env.login('pengguna_audit', ADMIN_TEST_VALUE);
    const changedPassword = await env.request('POST', '/api/v1/auth/change-password', {
      token: auditUserSession.token,
      body: {
        current_password: ADMIN_TEST_VALUE,
        new_password: NEW_TEST_VALUE,
        confirm_password: NEW_TEST_VALUE,
      },
    });
    expect(changedPassword.status).toBe(200);
    await waitForOk('PATCH', `/api/v1/users/${auditUserId}`, ownerToken, {
      name: 'Pengguna Audit Diubah',
      password: NEW_TEST_VALUE,
    });

    const catalogLogs = await env.request(
      'GET',
      `/api/v1/audit-logs?action=catalog_item.update&q=${encodeURIComponent(oli.name)}`,
      { token: ownerToken },
    );
    expect(catalogLogs.status).toBe(200);
    const priceLog = catalogLogs.json.data[0] as any;
    expect(priceLog).toBeTruthy();
    const oldRupiah = `Rp ${oldPrice.toLocaleString('id-ID')}`;
    const newRupiah = `Rp ${newPrice.toLocaleString('id-ID')}`;
    expect(priceLog.summary).toBe(
      `Mengubah harga ${oli.name} dari ${oldRupiah} menjadi ${newRupiah}`,
    );
    expect(priceLog.actor_id).toBe(ownerId);
    expect(priceLog.actor_name).toBe('Pemilik Bengkel');
    expect(priceLog.actor_username).toBe('owner');
    expect(priceLog.actor_role).toBe('Owner');
    expect(priceLog.metadata.before.sell_price).toBe(oldPrice);
    expect(priceLog.metadata.after.sell_price).toBe(newPrice);

    const voidLogs = await env.request(
      'GET',
      `/api/v1/audit-logs?action=transaction.void&q=${encodeURIComponent(targetTx.invoice_number)}`,
      { token: ownerToken },
    );
    expect(voidLogs.status).toBe(200);
    const voidLog = voidLogs.json.data[0] as any;
    expect(voidLog).toBeTruthy();
    expect(voidLog.entity_type).toBe('transaction');
    expect(voidLog.summary).toContain('Dibatalkan');
    expect(voidLog.summary.toLowerCase()).not.toContain('void');
    expect(voidLog.summary).toContain(targetTx.invoice_number);
    expect(voidLog.metadata.before.status).toBe('completed');
    expect(voidLog.metadata.after.status).toBe('voided');

    const settingsLogs = await env.request(
      'GET',
      '/api/v1/audit-logs?action=settings.update&module=settings',
      { token: ownerToken },
    );
    expect(settingsLogs.status).toBe(200);
    const settingsLog = settingsLogs.json.data[0] as any;
    expect(settingsLog.summary).toContain('Mengubah pengaturan bengkel');
    expect(settingsLog.summary).toContain('nama bengkel');
    expect(settingsLog.metadata.before.workshop_name).toBeDefined();
    expect(settingsLog.metadata.after.workshop_name).toBe('Bengkel Audit');

    const passwordLogs = await env.request(
      'GET',
      `/api/v1/audit-logs?action=${encodeURIComponent('auth.change_password')}&actor_id=${auditUserId}`,
      { token: ownerToken },
    );
    expect(passwordLogs.status).toBe(200);
    const passwordLog = passwordLogs.json.data.find(
      (row: { action: string }) => row.action === 'auth.change_password',
    );
    expect(passwordLog, JSON.stringify(passwordLogs.json)).toBeTruthy();
    expect(passwordLog.summary).toContain('Mengubah kata sandi');
    expect(passwordLog.actor_name).toBe('Pengguna Audit Diubah');
    expect(passwordLog.metadata.sessions_revoked).toBeGreaterThanOrEqual(0);

    const userUpdateLogs = await env.request(
      'GET',
      '/api/v1/audit-logs?action=user.update&entity_type=user&q=pengguna_audit',
      { token: ownerToken },
    );
    expect(userUpdateLogs.status).toBe(200);
    const userUpdateLog = userUpdateLogs.json.data[0] as any;
    expect(userUpdateLog).toBeTruthy();
    expect(userUpdateLog.summary).toContain('Mengubah pengguna');
    expect(userUpdateLog.summary).toContain('kata sandi diubah');
    expect(userUpdateLog.metadata.kata_sandi_diubah).toBe(true);
    expect(userUpdateLog.metadata.before.name).toBe('Pengguna Audit');
    expect(userUpdateLog.metadata.after.name).toBe('Pengguna Audit Diubah');

    const rolePermissionsLogs = await env.request(
      'GET',
      '/api/v1/audit-logs?action=role.permissions.update&entity_type=role',
      { token: adminToken },
    );
    expect(rolePermissionsLogs.status).toBe(200);
    expect(rolePermissionsLogs.json.data.length).toBeGreaterThan(0);
    expect(rolePermissionsLogs.json.data[0].summary).toContain('Mengubah hak akses peran');
  });

  it('filters by date, actor, module/entity_type, action, q, and paginates', async () => {
    const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const byDate = await env.request(
      'GET',
      `/api/v1/audit-logs?from=${today}&to=${today}&limit=100`,
      { token: ownerToken },
    );
    expect(byDate.status).toBe(200);
    expect(byDate.json.data.length).toBeGreaterThan(0);

    const invalidDate = await env.request('GET', '/api/v1/audit-logs?from=2026-99-99', {
      token: ownerToken,
    });
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.json.error.code).toBe('VALIDATION_ERROR');

    const adminCategory = await env.request('POST', '/api/v1/categories', {
      token: adminToken,
      body: { name: `Kategori Admin Filter ${Date.now()}`, type: 'both' },
    });
    expect(adminCategory.status).toBe(201);

    const byActor = await env.request(
      'GET',
      `/api/v1/audit-logs?actor_id=${adminId}&limit=100`,
      { token: ownerToken },
    );
    expect(byActor.status).toBe(200);
    expect(byActor.json.data.length).toBeGreaterThan(0);
    for (const row of byActor.json.data) {
      expect(row.actor_id).toBe(adminId);
      expect(row.actor_name).toBe('Admin Audit');
      expect(row.actor_role).toBe('Admin');
    }

    const byModule = await env.request('GET', '/api/v1/audit-logs?module=catalog&limit=100', {
      token: ownerToken,
    });
    expect(byModule.status).toBe(200);
    expect(byModule.json.data.length).toBeGreaterThan(0);
    const moduleCatalogTypes = new Set<string>();
    for (const row of byModule.json.data) {
      expect(['catalog_item', 'service_category']).toContain(row.entity_type);
      expect(row.module).toBe('catalog');
      moduleCatalogTypes.add(row.entity_type);
    }
    expect(moduleCatalogTypes.size).toBeGreaterThanOrEqual(1);

    const byUsersModule = await env.request('GET', '/api/v1/audit-logs?module=users&limit=100', {
      token: ownerToken,
    });
    expect(byUsersModule.status).toBe(200);
    expect(byUsersModule.json.data.length).toBeGreaterThan(0);
    for (const row of byUsersModule.json.data) {
      expect(row.entity_type).toBe('user');
      expect(row.module).toBe('users');
    }

    const byEntityType = await env.request(
      'GET',
      '/api/v1/audit-logs?entity_type=transaction&limit=100',
      { token: ownerToken },
    );
    expect(byEntityType.status).toBe(200);
    for (const row of byEntityType.json.data) {
      expect(row.entity_type).toBe('transaction');
    }

    const byAction = await env.request('GET', '/api/v1/audit-logs?action=stock_in.create', {
      token: ownerToken,
    });
    expect(byAction.status).toBe(200);
    expect(byAction.json.data.length).toBeGreaterThan(0);
    for (const row of byAction.json.data) {
      expect(row.action).toBe('stock_in.create');
    }

    const uniqueCategory = `Kategori Filter ${Date.now()}`;
    const createdCategory = await env.request('POST', '/api/v1/categories', {
      token: ownerToken,
      body: { name: uniqueCategory, type: 'both' },
    });
    expect(createdCategory.status).toBe(201);
    const byQuery = await env.request(
      'GET',
      `/api/v1/audit-logs?q=${encodeURIComponent(uniqueCategory)}`,
      { token: ownerToken },
    );
    expect(byQuery.status).toBe(200);
    expect(byQuery.json.data.length).toBeGreaterThan(0);
    expect(byQuery.json.data.some((row: { action: string }) => row.action === 'category.create')).toBe(
      true,
    );

    const page1 = await env.request('GET', '/api/v1/audit-logs?page=1&limit=2', {
      token: ownerToken,
    });
    const page2 = await env.request('GET', '/api/v1/audit-logs?page=2&limit=2', {
      token: ownerToken,
    });
    expect(page1.status).toBe(200);
    expect(page2.status).toBe(200);
    expect(page1.json.data).toHaveLength(2);
    expect(page1.json.meta).toMatchObject({ page: 1, limit: 2 });
    expect(page1.json.meta.total).toBeGreaterThan(2);
    expect(page1.json.meta.total_pages).toBe(Math.ceil(page1.json.meta.total / 2));
    expect(page1.json.data[0].id).not.toBe(page2.json.data[0].id);
  });

  it('searches q against human summary text and formats tax rate as percent', async () => {
    const currentSettings = await env.request('GET', '/api/v1/settings', { token: ownerToken });
    expect(currentSettings.status).toBe(200);
    const currentTax = currentSettings.json.data.tax_rate_percent as number;
    const midTax = currentTax === 11 ? 12 : 11;
    const finalTax = midTax === 12 ? 13 : 12;
    await waitForOk('PATCH', '/api/v1/settings', ownerToken, { tax_rate_percent: midTax });
    await waitForOk('PATCH', '/api/v1/settings', ownerToken, { tax_rate_percent: finalTax });

    const taxLogsByQuery = await env.request(
      'GET',
      `/api/v1/audit-logs?action=settings.update&q=${encodeURIComponent('persentase pajak')}`,
      { token: ownerToken },
    );
    expect(taxLogsByQuery.status).toBe(200);
    const taxLog = taxLogsByQuery.json.data.find(
      (row: { metadata?: { after?: { tax_rate_percent?: number } } }) =>
        row.metadata?.after?.tax_rate_percent === finalTax,
    ) as { summary: string } | undefined;
    expect(taxLog).toBeTruthy();
    expect(taxLog!.summary).toContain(`persentase pajak dari ${midTax}% menjadi ${finalTax}%`);
    expect(taxLog!.summary).not.toContain('Rp');

    const completed = await env.request('GET', '/api/v1/transactions?status=completed', {
      token: ownerToken,
    });
    expect(completed.status).toBe(200);
    const tx = completed.json.data[0] as { id: string; invoice_number: string };
    expect(tx).toBeTruthy();
    await waitForOk('POST', `/api/v1/transactions/${tx.id}/void`, ownerToken, {
      void_reason: 'Uji pencarian ringkasan',
    });
    const byVoidSummary = await env.request(
      'GET',
      `/api/v1/audit-logs?q=${encodeURIComponent('Dibatalkan')}`,
      { token: ownerToken },
    );
    expect(byVoidSummary.status).toBe(200);
    expect(byVoidSummary.json.data.length).toBeGreaterThan(0);
    expect(
      byVoidSummary.json.data.some(
        (row: { action: string; summary: string; entity_id: string }) =>
          row.action === 'transaction.void' && row.entity_id === tx.id && row.summary.includes('Dibatalkan'),
      ),
    ).toBe(true);

    const username = `ringkasan_sandi_${Date.now()}`;
    const created = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Pengguna Ringkasan Sandi',
        username,
        password: ADMIN_TEST_VALUE,
        role: 'kasir',
      },
    });
    expect(created.status).toBe(201);
    const session = await env.login(username, ADMIN_TEST_VALUE);
    const changed = await env.request('POST', '/api/v1/auth/change-password', {
      token: session.token,
      body: {
        current_password: ADMIN_TEST_VALUE,
        new_password: NEW_TEST_VALUE,
        confirm_password: NEW_TEST_VALUE,
      },
    });
    expect(changed.status).toBe(200);

    const byPasswordSummary = await env.request(
      'GET',
      `/api/v1/audit-logs?q=${encodeURIComponent('kata sandi')}&limit=100`,
      { token: ownerToken },
    );
    expect(byPasswordSummary.status).toBe(200);
    expect(byPasswordSummary.json.data.length).toBeGreaterThan(0);
    const passwordRows = byPasswordSummary.json.data.filter(
      (row: { action: string }) => row.action === 'auth.change_password',
    );
    expect(
      passwordRows.length,
      JSON.stringify(byPasswordSummary.json.data.map((row: { action: string; entity_id: string; summary: string }) => [row.action, row.entity_id, row.summary]).slice(0, 15)),
    ).toBeGreaterThan(0);
    expect(
      passwordRows.some(
        (row: { entity_id: string; summary: string }) =>
          row.entity_id === created.json.data.id && row.summary.includes('kata sandi'),
      ),
    ).toBe(true);
  });

  it('provides searchable actor options and filter options', async () => {
    const actorsSearch = await env.request('GET', '/api/v1/audit-logs/actors?q=owner', {
      token: ownerToken,
    });
    expect(actorsSearch.status).toBe(200);
    expect(Array.isArray(actorsSearch.json.data)).toBe(true);
    const ownerActor = actorsSearch.json.data.find((actor: { id: string }) => actor.id === ownerId);
    expect(ownerActor).toMatchObject({
      name: 'Pemilik Bengkel',
      username: 'owner',
      role_code: 'owner',
    });
    expect(ownerActor.total).toBeGreaterThan(0);

    const adminActorSearch = await env.request('GET', '/api/v1/audit-logs/actors?q=admin', {
      token: adminToken,
    });
    expect(adminActorSearch.status).toBe(200);
    expect(adminActorSearch.json.data.some((actor: { id: string }) => actor.id === adminId)).toBe(
      true,
    );

    const options = await env.request('GET', '/api/v1/audit-logs/options', {
      token: adminToken,
    });
    expect(options.status).toBe(200);
    expect(options.json.data.actors.length).toBeGreaterThan(0);
    const moduleValues = options.json.data.modules.map((item: { value: string }) => item.value);
    expect(new Set(moduleValues).size).toBe(moduleValues.length);
    expect(moduleValues).toContain('transactions');
    expect(moduleValues).toContain('users');
    expect(moduleValues).toContain('catalog');
    expect(moduleValues).not.toContain('auth');
    expect(moduleValues).not.toContain('categories');
    expect(
      options.json.data.actions.some((item: { value: string }) => item.value === 'transaction.void'),
    ).toBe(true);
  });

  it('never leaks sensitive metadata or secrets in audit log responses', async () => {
    const allLogs = await fetchAllAuditLogs(ownerToken);
    const serialized = JSON.stringify(allLogs);
    expect(serialized).not.toContain(ADMIN_TEST_VALUE);
    expect(serialized).not.toContain(NEW_TEST_VALUE);
    expect(serialized).not.toMatch(/\$2[aby]\$\d{2}\$/);
    expect(serialized).not.toMatch(/\$argon2/);

    const auditUserLogs = allLogs.filter(
      (log) => log.action === 'user.update' || log.action === 'auth.change_password',
    );
    expect(auditUserLogs.length).toBeGreaterThan(0);
    for (const log of auditUserLogs) {
      expect(collectSensitiveKeys(log.metadata)).toEqual([]);
      expect(JSON.stringify(log.metadata)).not.toMatch(/\$2[aby]\$/);
    }

    const catalogLog = allLogs.find((log) => log.action === 'catalog_item.update');
    expect(collectSensitiveKeys(catalogLog?.metadata ?? {})).toEqual([]);
    const voidLog = allLogs.find((log) => log.action === 'transaction.void');
    expect(voidLog?.summary).toContain('Dibatalkan');
    expect(voidLog?.summary.toLowerCase()).not.toContain('void');
  });
});
