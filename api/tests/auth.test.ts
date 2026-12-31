import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import { and, eq } from 'drizzle-orm';
import { auditLogs } from '../src/modules/system/schema';
import { startTestEnv, type TestEnv } from './helpers';

let env: TestEnv;

beforeAll(async () => {
  env = await startTestEnv();
  await env.seed();
});

afterAll(async () => {
  await env.close();
});

describe('health & auth', () => {
  it('exposes a public health endpoint', async () => {
    const response = await env.request('GET', '/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.json.data.status).toBe('ok');
    expect(response.json.data.database).toBe('connected');
  });

  it('publishes OpenAPI JSON and configured CORS headers', async () => {
    const openapi = await env.request('GET', '/openapi.json');
    expect(openapi.status).toBe(200);
    expect(openapi.json.openapi).toBe('3.1.0');
    expect(openapi.json.paths).toHaveProperty('/auth/login');
    expect(openapi.json.paths).toHaveProperty('/transactions');
    expect(openapi.json.paths).toHaveProperty('/reports/sales');
    expect(openapi.json.components.securitySchemes.bearerAuth.scheme).toBe('bearer');

    const preflight = await env.request('OPTIONS', '/api/v1/auth/login', {
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,idempotency-key',
      },
    });
    expect(preflight.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');

    const notFound = await env.request('GET', '/api/v1/does-not-exist');
    expect(notFound.status).toBe(404);
    expect(notFound.json.error.code).toBe('NOT_FOUND');
  });

  it('logs in owner and returns profile via /auth/me', async () => {
    const owner = await env.login('owner', 'owner12345');
    expect(owner.user.role).toBe('owner');
    expect(owner.token.split('.')).toHaveLength(3);

    const me = await env.request('GET', '/api/v1/auth/me', { token: owner.token });
    expect(me.status).toBe(200);
    expect(me.json.data).toMatchObject({
      username: 'owner',
      role: 'owner',
      is_active: true,
    });
    expect(me.json.data.password_hash).toBeUndefined();
  });

  it('rejects invalid credentials and inactive accounts with 401', async () => {
    const wrong = await env.request('POST', '/api/v1/auth/login', {
      body: { username: 'kasir1', password: 'not-the-password' },
    });
    expect(wrong.status).toBe(401);
    expect(wrong.json.error.code).toBe('UNAUTHORIZED');

    const owner = await env.login('owner', 'owner12345');
    const created = await env.request('POST', '/api/v1/users', {
      token: owner.token,
      body: { name: 'Kasir Nonaktif', username: 'kasir_nonaktif', password: 'password123', role: 'kasir' },
    });
    expect(created.status).toBe(201);
    const patch = await env.request('PATCH', `/api/v1/users/${created.json.data.id}`, {
      token: owner.token,
      body: { is_active: false },
    });
    expect(patch.status).toBe(200);
    const loginInactive = await env.request('POST', '/api/v1/auth/login', {
      body: { username: 'kasir_nonaktif', password: 'password123' },
    });
    expect(loginInactive.status).toBe(401);
  });

  it('rotates refresh tokens and rejects replay/logout tokens', async () => {
    const kasir = await env.login('kasir1', 'kasir12345');
    const refreshed = await env.request('POST', '/api/v1/auth/refresh', {
      body: { refresh_token: kasir.refreshToken },
    });
    expect(refreshed.status).toBe(200);
    const newRefresh = refreshed.json.data.refresh_token as string;
    expect(newRefresh).not.toBe(kasir.refreshToken);

    const replay = await env.request('POST', '/api/v1/auth/refresh', {
      body: { refresh_token: kasir.refreshToken },
    });
    expect(replay.status).toBe(401);

    const me = await env.request('GET', '/api/v1/auth/me', {
      token: refreshed.json.data.access_token,
    });
    expect(me.status).toBe(200);
    expect(me.json.data.username).toBe('kasir1');

    const logout = await env.request('POST', '/api/v1/auth/logout', {
      token: refreshed.json.data.access_token,
      body: { refresh_token: newRefresh },
    });
    expect(logout.status).toBe(200);
    expect(logout.json.data.logged_out).toBe(true);

    const afterLogout = await env.request('POST', '/api/v1/auth/refresh', {
      body: { refresh_token: newRefresh },
    });
    expect(afterLogout.status).toBe(401);
  });

  it('supports HttpOnly refresh cookie for web clients', async () => {
    const response = await env.request('POST', '/api/v1/auth/login', {
      headers: { 'x-client-type': 'web' },
      body: { username: 'owner', password: 'owner12345' },
    });
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('refresh_token=');
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie).toContain('Path=/api/v1/auth');

    const cookieHeader = cookie.split(';')[0] ?? '';
    const refreshed = await env.request('POST', '/api/v1/auth/refresh', {
      headers: { cookie: cookieHeader, 'x-client-type': 'web' },
      body: {},
    });
    expect(refreshed.status).toBe(200);
    expect(refreshed.headers.get('set-cookie') ?? '').toContain('refresh_token=');

    const logout = await env.request('POST', '/api/v1/auth/logout', {
      token: refreshed.json.data.access_token,
      headers: { cookie: cookieHeader },
      body: {},
    });
    expect(logout.status).toBe(200);
    expect((logout.headers.get('set-cookie') ?? '').toLowerCase()).toContain('max-age=0');
  });

  it('accepts cookie-only refresh & logout with application/json Content-Type and empty body', async () => {
    const response = await env.request('POST', '/api/v1/auth/login', {
      headers: { 'x-client-type': 'web' },
      body: { username: 'owner', password: 'owner12345' },
    });
    expect(response.status).toBe(200);
    const cookieHeader = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    expect(cookieHeader).toContain('refresh_token=');

    const refreshed = await env.request('POST', '/api/v1/auth/refresh', {
      headers: { cookie: cookieHeader, 'content-type': 'application/json', 'x-client-type': 'web' },
    });
    expect(refreshed.status).toBe(200);
    const rotatedCookie = (refreshed.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    expect(rotatedCookie).toContain('refresh_token=');
    expect(rotatedCookie).not.toBe(cookieHeader);

    const logout = await env.request('POST', '/api/v1/auth/logout', {
      headers: { cookie: rotatedCookie, 'content-type': 'application/json', 'x-client-type': 'web' },
    });
    expect(logout.status).toBe(200);
    expect(logout.json.data.logged_out).toBe(true);
    expect((logout.headers.get('set-cookie') ?? '').toLowerCase()).toContain('max-age=0');
  });

  it('revokes refresh token on logout even when access token is expired', async () => {
    const kasir = await env.login('kasir1', 'kasir12345');
    const nowSeconds = Math.floor(Date.now() / 1000);
    const expiredToken = await new SignJWT({ role: 'kasir', username: 'kasir1', typ: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(kasir.user.id)
      .setIssuedAt(nowSeconds - 7200)
      .setExpirationTime(nowSeconds - 3600)
      .sign(new TextEncoder().encode('test-secret-for-autopos-integration-tests-32chars'));

    const me = await env.request('GET', '/api/v1/auth/me', { token: expiredToken });
    expect(me.status).toBe(401);

    const logout = await env.request('POST', '/api/v1/auth/logout', {
      token: expiredToken,
      body: { refresh_token: kasir.refreshToken },
    });
    expect(logout.status).toBe(200);
    expect(logout.json.data.logged_out).toBe(true);

    const refreshAfter = await env.request('POST', '/api/v1/auth/refresh', {
      body: { refresh_token: kasir.refreshToken },
    });
    expect(refreshAfter.status).toBe(401);
  });

  it('returns a safe 200 on logout without access token or with unknown refresh token', async () => {
    const withoutToken = await env.request('POST', '/api/v1/auth/logout', {
      body: { refresh_token: 'rt_unknown_token' },
    });
    expect(withoutToken.status).toBe(200);
    expect(withoutToken.json.data.logged_out).toBe(true);

    const empty = await env.request('POST', '/api/v1/auth/logout', { body: {} });
    expect(empty.status).toBe(200);
    expect(empty.json.data.logged_out).toBe(true);
  });

  it('rate limits repeated failed logins and ignores spoofed X-Forwarded-For', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const failed = await env.request('POST', '/api/v1/auth/login', {
        // A client rotating X-Forwarded-For must not escape the bucket while
        // TRUST_PROXY is disabled (default): the socket IP is used instead.
        headers: { 'x-forwarded-for': `10.9.9.${attempt}` },
        body: { username: 'ratelimit_target', password: 'wrong-password' },
      });
      expect(failed.status).toBe(401);
    }
    const blocked = await env.request('POST', '/api/v1/auth/login', {
      headers: { 'x-forwarded-for': '10.9.9.99' },
      body: { username: 'ratelimit_target', password: 'wrong-password' },
    });
    expect(blocked.status).toBe(429);
    expect(blocked.json.error.code).toBe('RATE_LIMITED');
  });

  it('sanitises over-long forwarding headers before audited actions', async () => {
    const owner = await env.login('owner', 'owner12345');
    const response = await env.request('POST', '/api/v1/categories', {
      token: owner.token,
      headers: { 'x-forwarded-for': '1'.repeat(500), 'x-real-ip': '2'.repeat(500) },
      body: { name: 'Kategori Header Panjang', type: 'both' },
    });
    expect(response.status).toBe(201);
  });
});

describe('change password', () => {
  async function createPasswordUser(ownerToken: string, username: string) {
    const created = await env.request('POST', '/api/v1/users', {
      token: ownerToken,
      body: {
        name: `Pengguna ${username}`,
        username,
        password: 'password123',
        role: 'kasir',
      },
    });
    expect(created.status).toBe(201);
    return created.json.data.id as string;
  }

  it('changes password, revokes refresh sessions, and logs audit without secrets', async () => {
    const owner = await env.login('owner', 'owner12345');
    const userId = await createPasswordUser(owner.token, 'change_pw_ok');
    const sessionA = await env.login('change_pw_ok', 'password123');
    const sessionB = await env.login('change_pw_ok', 'password123');

    const changed = await env.request('POST', '/api/v1/auth/change-password', {
      token: sessionA.token,
      body: {
        current_password: 'password123',
        new_password: 'newpassword123',
        confirm_password: 'newpassword123',
      },
    });
    expect(changed.status).toBe(200);
    expect(changed.json.data.changed).toBe(true);
    expect(JSON.stringify(changed.json)).not.toContain('password123');
    expect(JSON.stringify(changed.json)).not.toContain('newpassword123');

    const oldLogin = await env.request('POST', '/api/v1/auth/login', {
      body: { username: 'change_pw_ok', password: 'password123' },
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await env.login('change_pw_ok', 'newpassword123');
    expect(newLogin.user.username).toBe('change_pw_ok');

    const revoked = await env.request('POST', '/api/v1/auth/refresh', {
      body: { refresh_token: sessionB.refreshToken },
    });
    expect(revoked.status).toBe(401);

    const rows = await env.database.db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, 'auth.change_password'), eq(auditLogs.entityId, userId)));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorId).toBe(userId);
    expect(rows[0]?.entityType).toBe('user');
    const serialized = JSON.stringify(rows[0]);
    expect(serialized).not.toContain('password123');
    expect(serialized).not.toContain('newpassword123');
    const metadata = rows[0]?.metadata as Record<string, unknown>;
    expect(metadata).not.toHaveProperty('password');
    expect(metadata).not.toHaveProperty('current_password');
    expect(metadata).not.toHaveProperty('new_password');
    expect(metadata).not.toHaveProperty('password_hash');
  });

  it('rejects wrong current password', async () => {
    const owner = await env.login('owner', 'owner12345');
    await createPasswordUser(owner.token, 'change_pw_wrong');
    const session = await env.login('change_pw_wrong', 'password123');

    const response = await env.request('POST', '/api/v1/auth/change-password', {
      token: session.token,
      body: {
        current_password: 'wrong-current-password',
        new_password: 'newpassword123',
      },
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('VALIDATION_ERROR');
    expect(response.json.error.message).toBe('Kata sandi saat ini tidak sesuai.');
  });

  it('rejects new password identical to current password', async () => {
    const owner = await env.login('owner', 'owner12345');
    await createPasswordUser(owner.token, 'change_pw_same');
    const session = await env.login('change_pw_same', 'password123');

    const response = await env.request('POST', '/api/v1/auth/change-password', {
      token: session.token,
      body: {
        current_password: 'password123',
        new_password: 'password123',
      },
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('VALIDATION_ERROR');
    expect(response.json.error.message).toBe(
      'Kata sandi baru harus berbeda dari kata sandi saat ini.',
    );
  });

  it('rejects short new password', async () => {
    const owner = await env.login('owner', 'owner12345');
    await createPasswordUser(owner.token, 'change_pw_short');
    const session = await env.login('change_pw_short', 'password123');

    const response = await env.request('POST', '/api/v1/auth/change-password', {
      token: session.token,
      body: {
        current_password: 'password123',
        new_password: 'short',
      },
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('VALIDATION_ERROR');
    expect(response.json.error.details?.[0]?.field).toBe('new_password');
  });

  it('requires authentication', async () => {
    const response = await env.request('POST', '/api/v1/auth/change-password', {
      body: {
        current_password: 'password123',
        new_password: 'newpassword123',
      },
    });
    expect(response.status).toBe(401);
  });
});

describe('users & RBAC', () => {
  it('forbids kasir from owner-only endpoints', async () => {
    const kasir = await env.login('kasir1', 'kasir12345');
    const endpoints: Array<[string, string, unknown?]> = [
      ['GET', '/api/v1/users'],
      ['POST', '/api/v1/users', { name: 'X', username: 'xyz', password: 'password123', role: 'kasir' }],
      ['POST', '/api/v1/categories', { name: 'Kategori X', type: 'both' }],
      ['POST', '/api/v1/catalog-items', { name: 'Item X', type: 'service', sell_price: 1000 }],
      ['GET', '/api/v1/stock-ins'],
      ['GET', '/api/v1/reports/dashboard'],
      ['GET', '/api/v1/reports/sales?from=2026-12-01&to=2026-12-22'],
      ['PATCH', '/api/v1/settings', { workshop_name: 'Hacked' }],
    ];
    for (const [method, url, body] of endpoints) {
      const response = await env.request(method, url, { token: kasir.token, body });
      expect(response.status, `${method} ${url}`).toBe(403);
      expect(response.json.error.code).toBe('FORBIDDEN');
    }
  });

  it('lets owner manage users and protects the owner account', async () => {
    const owner = await env.login('owner', 'owner12345');
    const created = await env.request('POST', '/api/v1/users', {
      token: owner.token,
      body: { name: 'Siti Kasir', username: 'Kasir2', password: 'password123', role: 'kasir' },
    });
    expect(created.status).toBe(201);
    expect(created.json.data.username).toBe('kasir2');
    expect(created.json.data.password_hash).toBeUndefined();

    const duplicate = await env.request('POST', '/api/v1/users', {
      token: owner.token,
      body: { name: 'Siti Lain', username: 'kasir2', password: 'password123', role: 'kasir' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json.error.code).toBe('DUPLICATE_USERNAME');

    const list = await env.request('GET', '/api/v1/users?q=kasir&limit=10', { token: owner.token });
    expect(list.status).toBe(200);
    expect(list.json.meta.total).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(list.json)).not.toContain('password');

    const me = await env.request('GET', '/api/v1/auth/me', { token: owner.token });
    const selfDeactivate = await env.request('PATCH', `/api/v1/users/${me.json.data.id}`, {
      token: owner.token,
      body: { is_active: false },
    });
    expect(selfDeactivate.status).toBe(400);
    expect(selfDeactivate.json.error.details[0].field).toBe('is_active');

    const selfDemote = await env.request('PATCH', `/api/v1/users/${me.json.data.id}`, {
      token: owner.token,
      body: { role: 'kasir' },
    });
    expect(selfDemote.status).toBe(400);
    expect(selfDemote.json.error.details[0].field).toBe('role');

    const updated = await env.request('PATCH', `/api/v1/users/${created.json.data.id}`, {
      token: owner.token,
      body: { name: 'Siti Rahma', password: 'newpassword123' },
    });
    expect(updated.status).toBe(200);
    expect(updated.json.data.name).toBe('Siti Rahma');
    const relogin = await env.login('kasir2', 'newpassword123');
    expect(relogin.user.role).toBe('kasir');
  });

  it('deactivated user cannot use access token or refresh token', async () => {
    const owner = await env.login('owner', 'owner12345');
    const created = await env.request('POST', '/api/v1/users', {
      token: owner.token,
      body: { name: 'Kasir Toggle', username: 'kasir_toggle', password: 'password123', role: 'kasir' },
    });
    expect(created.status).toBe(201);
    const session = await env.login('kasir_toggle', 'password123');
    const deactivate = await env.request('PATCH', `/api/v1/users/${created.json.data.id}`, {
      token: owner.token,
      body: { is_active: false },
    });
    expect(deactivate.status).toBe(200);

    const me = await env.request('GET', '/api/v1/auth/me', { token: session.token });
    expect(me.status).toBe(401);
    const refresh = await env.request('POST', '/api/v1/auth/refresh', {
      body: { refresh_token: session.refreshToken },
    });
    expect(refresh.status).toBe(401);
  });
});
