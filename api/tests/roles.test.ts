import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { users } from '../src/modules/auth/schema';
import { hasPermission, permissionMatrixFromRows } from '../src/modules/auth/permissions';
import { startTestEnv, type TestEnv } from './helpers';

let env: TestEnv;
let ownerToken: string;
let kasirToken: string;
let ownerRoleId: string;
let adminRoleId: string;
let cashierRoleId: string;

async function waitForBlockedBackend(timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await env.database.pool.query<{ waiting: number }>(
      `select count(*)::int as waiting
       from pg_stat_activity
       where datname = current_database()
         and pid <> pg_backend_pid()
         and wait_event_type = 'Lock'`,
    );
    if ((result.rows[0]?.waiting ?? 0) > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Timed out waiting for a blocked backend');
}

type RoleRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_builtin: boolean;
  users_count: number;
};

async function listRoles(token = ownerToken): Promise<RoleRecord[]> {
  const response = await env.request('GET', '/api/v1/roles', { token });
  expect(response.status).toBe(200);
  return response.json.data as RoleRecord[];
}

async function getRole(code: string): Promise<RoleRecord> {
  const roles = await listRoles();
  const role = roles.find((item) => item.code === code);
  if (!role) throw new Error(`Role ${code} not found`);
  return role;
}

async function getPermissions(roleId: string, token = ownerToken) {
  const response = await env.request('GET', `/api/v1/roles/${roleId}/permissions`, { token });
  expect(response.status).toBe(200);
  return response.json.data as {
    role: RoleRecord;
    modules: Array<{
      module: string;
      label: string;
      locked: boolean;
      permissions: { view: boolean; create: boolean; update: boolean; delete: boolean };
    }>;
  };
}

async function createCustomRole(name: string, token = ownerToken) {
  const response = await env.request('POST', '/api/v1/roles', {
    token,
    body: { name, description: `Deskripsi ${name}` },
  });
  expect(response.status).toBe(201);
  return response.json.data as RoleRecord;
}

beforeAll(async () => {
  env = await startTestEnv();
  await env.seed();
  ownerToken = (await env.login('owner', 'owner12345')).token;
  kasirToken = (await env.login('kasir1', 'kasir12345')).token;
  ownerRoleId = (await getRole('owner')).id;
  adminRoleId = (await getRole('admin')).id;
  cashierRoleId = (await getRole('cashier')).id;
});

afterAll(async () => {
  await env.close();
});

describe('roles & permissions RBAC', () => {
  it('seeds built-in roles owner, admin, cashier and locks the owner matrix', async () => {
    const roles = await listRoles();
    const byCode = new Map(roles.map((role) => [role.code, role]));
    expect(byCode.get('owner')?.is_builtin).toBe(true);
    expect(byCode.get('admin')?.is_builtin).toBe(true);
    expect(byCode.get('cashier')?.is_builtin).toBe(true);
    expect(byCode.get('cashier')?.name).toBe('Kasir');

    const ownerMatrix = await getPermissions(ownerRoleId);
    expect(ownerMatrix.modules).toHaveLength(11);
    expect(ownerMatrix.modules.every((item) => item.locked)).toBe(true);
    expect(
      ownerMatrix.modules.every(
        (item) =>
          item.permissions.view &&
          item.permissions.create &&
          item.permissions.update &&
          item.permissions.delete,
      ),
    ).toBe(true);
    expect(ownerMatrix.modules.find((item) => item.module === 'access')?.label).toBe('Hak Akses');
    expect(ownerMatrix.modules.find((item) => item.module === 'audit_logs')?.label).toBe('Lihat Log Aktivitas');

    const cashierMatrix = await getPermissions(cashierRoleId);
    const cashierAccess = cashierMatrix.modules.find((item) => item.module === 'access');
    expect(cashierAccess?.locked).toBe(true);
    expect(cashierAccess?.permissions).toEqual({
      view: false,
      create: false,
      update: false,
      delete: false,
    });
    const cashierUsers = cashierMatrix.modules.find((item) => item.module === 'users');
    expect(cashierUsers?.permissions.view).toBe(false);

    const adminMatrix = await getPermissions(adminRoleId);
    const adminAccess = adminMatrix.modules.find((item) => item.module === 'access');
    expect(adminAccess?.locked).toBe(false);
    expect(adminAccess?.permissions).toEqual({
      view: false,
      create: false,
      update: false,
      delete: false,
    });
    const adminAuditLogs = adminMatrix.modules.find((item) => item.module === 'audit_logs');
    expect(adminAuditLogs?.permissions.view).toBe(false);
    const cashierAuditLogs = cashierMatrix.modules.find((item) => item.module === 'audit_logs');
    expect(cashierAuditLogs?.permissions.view).toBe(false);
  });

  it('supports custom role CRUD with duplicate, built-in, and in-use deletion guards', async () => {
    const created = await createCustomRole('Kepala Mekanik');
    expect(created.code).toBe('kepala_mekanik');
    expect(created.is_builtin).toBe(false);
    expect(created.users_count).toBe(0);

    const duplicate = await env.request('POST', '/api/v1/roles', {
      token: ownerToken,
      body: { name: '  KEPALA MEKANIK ' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json.error.code).toBe('DUPLICATE_ROLE');

    const updated = await env.request('PATCH', `/api/v1/roles/${created.id}`, {
      token: ownerToken,
      body: { name: 'Kepala Mekanik Senior', description: 'Penanggung jawab bengkel' },
    });
    expect(updated.status).toBe(200);
    expect(updated.json.data.name).toBe('Kepala Mekanik Senior');
    expect(updated.json.data.description).toBe('Penanggung jawab bengkel');

    const matrix = await getPermissions(created.id);
    expect(
      matrix.modules.every(
        (item) =>
          !item.permissions.view &&
          !item.permissions.create &&
          !item.permissions.update &&
          !item.permissions.delete,
      ),
    ).toBe(true);

    const deleteBuiltin = await env.request('DELETE', `/api/v1/roles/${cashierRoleId}`, {
      token: ownerToken,
    });
    expect(deleteBuiltin.status).toBe(403);
    expect(deleteBuiltin.json.error.code).toBe('FORBIDDEN');

    const assignedUser = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Mekanik Senior',
        username: 'kepala_mekanik',
        password: 'password123',
        role_id: created.id,
      },
    });
    expect(assignedUser.status).toBe(201);
    expect(assignedUser.json.data.role_code).toBe('kepala_mekanik');
    expect(assignedUser.json.data.role).toBe('kasir');

    const deleteInUse = await env.request('DELETE', `/api/v1/roles/${created.id}`, {
      token: ownerToken,
    });
    expect(deleteInUse.status).toBe(409);
    expect(deleteInUse.json.error.code).toBe('ROLE_IN_USE');

    const unused = await createCustomRole('Gudang Sementara');
    const deleted = await env.request('DELETE', `/api/v1/roles/${unused.id}`, {
      token: ownerToken,
    });
    expect(deleted.status).toBe(200);
    expect(deleted.json.data).toEqual({ id: unused.id, action: 'deleted' });
  });

  it('restricts the Hak Akses module to admin only and locks the owner matrix', async () => {
    const custom = await createCustomRole('Role Akses Terbatas');

    const grantCashierAccess = await env.request(
      'PUT',
      `/api/v1/roles/${cashierRoleId}/permissions`,
      {
        token: ownerToken,
        body: { permissions: [{ module: 'access', view: true }] },
      },
    );
    expect(grantCashierAccess.status).toBe(400);
    expect(grantCashierAccess.json.error.code).toBe('VALIDATION_ERROR');
    expect(grantCashierAccess.json.error.details[0].field).toBe('permissions.access');

    const grantCustomAccess = await env.request(
      'PUT',
      `/api/v1/roles/${custom.id}/permissions`,
      {
        token: ownerToken,
        body: { permissions: [{ module: 'access', create: true }] },
      },
    );
    expect(grantCustomAccess.status).toBe(400);
    expect(grantCustomAccess.json.error.code).toBe('VALIDATION_ERROR');

    const editOwner = await env.request('PUT', `/api/v1/roles/${ownerRoleId}/permissions`, {
      token: ownerToken,
      body: { permissions: [{ module: 'access', view: false }] },
    });
    expect(editOwner.status).toBe(403);
    expect(editOwner.json.error.code).toBe('FORBIDDEN');

    const grantAdminAccess = await env.request(
      'PUT',
      `/api/v1/roles/${adminRoleId}/permissions`,
      {
        token: ownerToken,
        body: { permissions: [{ module: 'access', view: true, create: true, update: true }] },
      },
    );
    expect(grantAdminAccess.status).toBe(200);
    const accessModule = grantAdminAccess.json.data.modules.find(
      (item: { module: string }) => item.module === 'access',
    );
    expect(accessModule.permissions).toEqual({
      view: true,
      create: true,
      update: true,
      delete: false,
    });
  });

  it('blocks kasir and custom roles from Hak Akses endpoints with 403', async () => {
    const custom = await createCustomRole('Kasir Terbatas');
    const createdUser = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Kasir Terbatas',
        username: 'kasir_terbatas',
        password: 'password123',
        role: 'kasir_terbatas',
      },
    });
    expect(createdUser.status).toBe(201);
    const customLogin = await env.login('kasir_terbatas', 'password123');
    const customToken = customLogin.token;

    for (const [method, url, body] of [
      ['GET', '/api/v1/roles'],
      ['GET', `/api/v1/roles/${custom.id}/permissions`],
      ['POST', '/api/v1/roles', { name: 'Role Liar' }],
      ['PUT', `/api/v1/roles/${cashierRoleId}/permissions`, { permissions: [{ module: 'access', view: true }] }],
    ] as Array<[string, string, unknown?]>) {
      const response = await env.request(method, url, { token: kasirToken, body });
      expect(response.status, `${method} ${url}`).toBe(403);
      expect(response.json.error.code).toBe('FORBIDDEN');

      const customResponse = await env.request(method, url, { token: customToken, body });
      expect(customResponse.status, `custom ${method} ${url}`).toBe(403);
    }

    const customMe = await env.request('GET', '/api/v1/auth/me', { token: customToken });
    expect(customMe.status).toBe(200);
    expect(customMe.json.data.role_code).toBe('kasir_terbatas');
    expect(customMe.json.data.role).toBe('kasir');
    expect(
      customMe.json.data.permissions.some(
        (entry: { module: string; view: boolean }) =>
          entry.module === 'access' && entry.view,
      ),
    ).toBe(false);
  });

  it('enforces the permission matrix on module endpoints and updates immediately', async () => {
    const custom = await createCustomRole('Petugas Pelanggan');
    await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Petugas Pelanggan',
        username: 'petugas_pelanggan',
        password: 'password123',
        role_id: custom.id,
      },
    });
    const session = await env.login('petugas_pelanggan', 'password123');

    const beforeCustomers = await env.request('GET', '/api/v1/customers', {
      token: session.token,
    });
    expect(beforeCustomers.status).toBe(403);

    const grant = await env.request('PUT', `/api/v1/roles/${custom.id}/permissions`, {
      token: ownerToken,
      body: { permissions: [{ module: 'customers', view: true }] },
    });
    expect(grant.status).toBe(200);

    const afterCustomers = await env.request('GET', '/api/v1/customers', {
      token: session.token,
    });
    expect(afterCustomers.status).toBe(200);

    const createCustomer = await env.request('POST', '/api/v1/customers', {
      token: session.token,
      body: { name: 'Pelanggan Ditolak' },
    });
    expect(createCustomer.status).toBe(403);

    const me = await env.request('GET', '/api/v1/auth/me', { token: session.token });
    expect(me.status).toBe(200);
    const customersEntry = me.json.data.permissions.find(
      (entry: { module: string }) => entry.module === 'customers',
    );
    expect(customersEntry).toMatchObject({ view: true, create: false, update: false, delete: false });
  });

  it('enforces delegated admin anti-privilege-escalation checks', async () => {
    await env.request('PUT', `/api/v1/roles/${adminRoleId}/permissions`, {
      token: ownerToken,
      body: {
        permissions: [{ module: 'catalog', view: true, create: true, update: true, delete: false }],
      },
    });
    const adminUser = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Admin Delegasi',
        username: 'admin1',
        password: 'password123',
        role: 'admin',
      },
    });
    expect(adminUser.status).toBe(201);
    expect(adminUser.json.data.role_code).toBe('admin');
    expect(adminUser.json.data.role).toBe('kasir');
    const adminSession = await env.login('admin1', 'password123');
    const adminToken = adminSession.token;

    const adminMe = await env.request('GET', '/api/v1/auth/me', { token: adminToken });
    expect(adminMe.status).toBe(200);
    expect(adminMe.json.data.role_code).toBe('admin');
    const adminCatalog = adminMe.json.data.permissions.find(
      (entry: { module: string }) => entry.module === 'catalog',
    );
    expect(adminCatalog.delete).toBe(false);

    const target = await createCustomRole('Target Delegasi');

    const selfEscalation = await env.request(
      'PUT',
      `/api/v1/roles/${adminRoleId}/permissions`,
      {
        token: adminToken,
        body: { permissions: [{ module: 'access', delete: true }] },
      },
    );
    expect(selfEscalation.status).toBe(403);

    const grantNotHeld = await env.request('PUT', `/api/v1/roles/${target.id}/permissions`, {
      token: adminToken,
      body: { permissions: [{ module: 'catalog', delete: true }] },
    });
    expect(grantNotHeld.status).toBe(403);
    expect(grantNotHeld.json.error.code).toBe('FORBIDDEN');

    const grantHeld = await env.request('PUT', `/api/v1/roles/${target.id}/permissions`, {
      token: adminToken,
      body: { permissions: [{ module: 'catalog', view: true, create: true, update: true }] },
    });
    expect(grantHeld.status).toBe(200);

    const grantAccessToCustom = await env.request(
      'PUT',
      `/api/v1/roles/${target.id}/permissions`,
      {
        token: adminToken,
        body: { permissions: [{ module: 'access', view: true }] },
      },
    );
    expect(grantAccessToCustom.status).toBe(400);

    const editOwnerRole = await env.request('PATCH', `/api/v1/roles/${ownerRoleId}`, {
      token: adminToken,
      body: { name: 'Owner Diubah Admin' },
    });
    expect(editOwnerRole.status).toBe(403);

    const deleteOwnerRole = await env.request('DELETE', `/api/v1/roles/${ownerRoleId}`, {
      token: adminToken,
    });
    expect(deleteOwnerRole.status).toBe(403);

    const ownerUser = await env.request('GET', '/api/v1/users?q=owner', { token: adminToken });
    expect(ownerUser.status).toBe(200);
    const ownerAccount = ownerUser.json.data.find(
      (row: { username: string }) => row.username === 'owner',
    );
    expect(ownerAccount).toBeTruthy();
    const editOwnerAccount = await env.request('PATCH', `/api/v1/users/${ownerAccount.id}`, {
      token: adminToken,
      body: { name: 'Owner Diubah' },
    });
    expect(editOwnerAccount.status).toBe(403);

    const assignOwnerRole = await env.request('POST', '/api/v1/users', {
      token: adminToken,
      body: {
        name: 'Owner Palsu',
        username: 'owner_palsu',
        password: 'password123',
        role: 'owner',
      },
    });
    expect(assignOwnerRole.status).toBe(403);

    const ownerGrantsDelete = await env.request(
      'PUT',
      `/api/v1/roles/${target.id}/permissions`,
      {
        token: ownerToken,
        body: { permissions: [{ module: 'catalog', view: true, create: true, update: true, delete: true }] },
      },
    );
    expect(ownerGrantsDelete.status).toBe(200);

    const assignHigherRole = await env.request('POST', '/api/v1/users', {
      token: adminToken,
      body: {
        name: 'Operator Katalog',
        username: 'operator_katalog',
        password: 'password123',
        role_id: target.id,
      },
    });
    expect(assignHigherRole.status).toBe(403);

    const adminDeleteRole = await env.request('DELETE', `/api/v1/roles/${target.id}`, {
      token: adminToken,
    });
    expect(adminDeleteRole.status).toBe(403);
  });

  it('protects the last active owner from deactivation or demotion', async () => {
    const me = await env.request('GET', '/api/v1/auth/me', { token: ownerToken });
    const ownerId = me.json.data.id as string;

    const selfDeactivate = await env.request('PATCH', `/api/v1/users/${ownerId}`, {
      token: ownerToken,
      body: { is_active: false },
    });
    expect(selfDeactivate.status).toBe(400);
    expect(selfDeactivate.json.error.details[0].field).toBe('is_active');

    const selfDemote = await env.request('PATCH', `/api/v1/users/${ownerId}`, {
      token: ownerToken,
      body: { role: 'admin' },
    });
    expect(selfDemote.status).toBe(400);
    expect(selfDemote.json.error.details[0].field).toBe('role');

    const secondOwner = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Owner Kedua',
        username: 'owner2',
        password: 'password123',
        role: 'owner',
      },
    });
    expect(secondOwner.status).toBe(201);
    expect(secondOwner.json.data.role_code).toBe('owner');
    expect(secondOwner.json.data.role).toBe('owner');

    const deactivateSecond = await env.request('PATCH', `/api/v1/users/${secondOwner.json.data.id}`, {
      token: ownerToken,
      body: { is_active: false },
    });
    expect(deactivateSecond.status).toBe(200);

    const againSelf = await env.request('PATCH', `/api/v1/users/${ownerId}`, {
      token: ownerToken,
      body: { is_active: false },
    });
    expect(againSelf.status).toBe(400);
  });

  it('returns 409 ROLE_IN_USE when a role is deleted while a user assignment is in flight', async () => {
    const role = await createCustomRole('Role Race Hapus');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let inserted!: () => void;
    const insertDone = new Promise<void>((resolve) => {
      inserted = resolve;
    });
    const assignTx = env.database.db.transaction(async (tx) => {
      await tx.insert(users).values({
        name: 'Pengguna Race',
        username: `race_role_${Date.now()}`,
        passwordHash: 'not-a-real-hash',
        role: 'kasir',
        roleId: role.id,
      });
      inserted();
      await gate;
    });
    await insertDone;

    const deletePromise = env.request('DELETE', `/api/v1/roles/${role.id}`, {
      token: ownerToken,
    });
    await waitForBlockedBackend();
    release();
    await assignTx;

    const deleted = await deletePromise;
    expect(deleted.status).toBe(409);
    expect(deleted.json.error.code).toBe('ROLE_IN_USE');
  });

  it('keeps at least one active owner when two owners are deactivated concurrently', async () => {
    const me = await env.request('GET', '/api/v1/auth/me', { token: ownerToken });
    const ownerId = me.json.data.id as string;
    const secondOwner = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Owner Race',
        username: `owner_race_${Date.now()}`,
        password: 'password123',
        role: 'owner',
      },
    });
    expect(secondOwner.status).toBe(201);
    const secondId = secondOwner.json.data.id as string;

    const actor1 = await env.services.auth.getAuthUser(ownerId);
    const actor2 = await env.services.auth.getAuthUser(secondId);
    expect(actor1).not.toBeNull();
    expect(actor2).not.toBeNull();

    const results = await Promise.allSettled([
      env.services.auth.updateUser(actor1!, secondId, { is_active: false }),
      env.services.auth.updateUser(actor2!, ownerId, { is_active: false }),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const failure = rejected[0] as PromiseRejectedResult;
    expect(failure.reason).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });

    const ownerRows = await env.database.db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.roleId, ownerRoleId));
    expect(ownerRows.filter((row) => row.isActive).length).toBeGreaterThanOrEqual(1);

    await env.database.db.update(users).set({ isActive: true }).where(eq(users.roleId, ownerRoleId));
  });

  it('evaluates the last active owner guard from fresh locked data', async () => {
    const me = await env.request('GET', '/api/v1/auth/me', { token: ownerToken });
    const ownerA = me.json.data.id as string;
    const ownerBResp = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Owner Stale',
        username: `owner_stale_${Date.now()}`,
        password: 'password123',
        role: 'owner',
      },
    });
    expect(ownerBResp.status).toBe(201);
    const ownerB = ownerBResp.json.data.id as string;
    await env.database.db
      .update(users)
      .set({ isActive: false })
      .where(eq(users.roleId, ownerRoleId));
    await env.database.db.update(users).set({ isActive: true }).where(eq(users.id, ownerB));
    const actorB = await env.services.auth.getAuthUser(ownerB);
    expect(actorB).not.toBeNull();

    let roleLocked!: () => void;
    const roleLockedPromise = new Promise<void>((resolve) => {
      roleLocked = resolve;
    });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const stateTx = env.database.db.transaction(async (tx) => {
      await tx.execute(sql`select id from roles where lower(code) = 'owner' for update`);
      roleLocked();
      await gate;
      await tx.update(users).set({ isActive: true }).where(eq(users.id, ownerA));
      await tx.update(users).set({ isActive: false }).where(eq(users.id, ownerB));
    });
    await roleLockedPromise;

    const staleDeactivate = env.services.auth.updateUser(actorB!, ownerA, { is_active: false });
    await waitForBlockedBackend();
    release();
    await stateTx;

    const outcome = await staleDeactivate.then(
      () => ({ ok: true as const }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    }

    const ownerRows = await env.database.db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.roleId, ownerRoleId));
    const activeOwnerIds = ownerRows.filter((row) => row.isActive).map((row) => row.id);
    expect(activeOwnerIds).toContain(ownerA);
    expect(activeOwnerIds).toHaveLength(1);

    await env.database.db.update(users).set({ isActive: true }).where(eq(users.roleId, ownerRoleId));
  });

  it('keeps dashboard permission aliased to reports (save/read and hasPermission)', () => {
    const aliased = permissionMatrixFromRows([
      { module: 'reports', canView: true, canCreate: false, canUpdate: false, canDelete: false },
    ]);
    expect(hasPermission(aliased, 'reports', 'view')).toBe(true);
    expect(hasPermission(aliased, 'dashboard', 'view')).toBe(true);
    expect(hasPermission(aliased, 'dashboard', 'create')).toBe(false);
  });

  it('syncs dashboard and reports permissions on save, including dashboard-only payloads', async () => {
    const custom = await createCustomRole('Supervisor Laporan');
    const reportsGrant = await env.request('PUT', `/api/v1/roles/${custom.id}/permissions`, {
      token: ownerToken,
      body: { permissions: [{ module: 'reports', view: true }] },
    });
    expect(reportsGrant.status).toBe(200);
    const matrixAfterReports = await getPermissions(custom.id);
    const dashboardAfterReports = matrixAfterReports.modules.find((item) => item.module === 'dashboard');
    const reportsAfterReports = matrixAfterReports.modules.find((item) => item.module === 'reports');
    expect(dashboardAfterReports?.permissions).toEqual({
      view: true,
      create: false,
      update: false,
      delete: false,
    });
    expect(reportsAfterReports?.permissions).toEqual(dashboardAfterReports?.permissions);

    const createdUser = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: 'Supervisor Laporan',
        username: `supervisor_laporan_${Date.now()}`,
        password: 'password123',
        role_id: custom.id,
      },
    });
    expect(createdUser.status).toBe(201);
    const session = await env.login(createdUser.json.data.username, 'password123');
    const dashboardResponse = await env.request('GET', '/api/v1/reports/dashboard', {
      token: session.token,
    });
    expect(dashboardResponse.status).toBe(200);

    const dashboardOnly = await env.request('PUT', `/api/v1/roles/${custom.id}/permissions`, {
      token: ownerToken,
      body: {
        permissions: [
          { module: 'dashboard', view: false, create: false, update: false, delete: false },
        ],
      },
    });
    expect(dashboardOnly.status).toBe(200);
    const matrixAfterDashboardOnly = await getPermissions(custom.id);
    for (const moduleKey of ['dashboard', 'reports']) {
      const entry = matrixAfterDashboardOnly.modules.find((item) => item.module === moduleKey);
      expect(entry?.permissions).toEqual({
        view: false,
        create: false,
        update: false,
        delete: false,
      });
    }
    const me = await env.request('GET', '/api/v1/auth/me', { token: session.token });
    expect(me.status).toBe(200);
    for (const moduleKey of ['dashboard', 'reports']) {
      const entry = me.json.data.permissions.find((item: { module: string }) => item.module === moduleKey);
      expect(entry).toMatchObject({ view: false, create: false, update: false, delete: false });
    }
  });
});
