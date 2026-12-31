import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context, Next } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppConfig } from '../../env';
import { appError } from '../../lib/errors';
import { errorResponses, jsonContent, okResponseSchema, paginatedResponseSchema, security } from '../../lib/openapi';
import { paginationMeta, paginationQuery, resolvePagination } from '../../lib/http';
import { getClientIp } from '../../lib/request';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from './service';
import type { TokenService } from '../../lib/tokens';
import {
  changePasswordRequestSchema,
  changePasswordResponseSchema,
  loginRequestSchema,
  loginResponseSchema,
  logoutRequestSchema,
  meResponseSchema,
  refreshRequestSchema,
  refreshResponseSchema,
  createUserSchema,
  updateUserSchema,
  userSchema,
} from './dto';

const REFRESH_COOKIE = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api/v1/auth';
const JSON_CONTENT_TYPE = /^application\/([a-z-.]+\+)?json/i;

async function acceptEmptyJsonBody(c: Context<AppEnv>, next: Next) {
  const contentType = c.req.header('content-type') ?? '';
  if (!JSON_CONTENT_TYPE.test(contentType)) return next();
  const raw = c.req.raw;
  const text = raw.body === null ? '' : await raw.clone().text();
  if (text.trim() === '') {
    const headers = new Headers(raw.headers);
    headers.delete('content-length');
    const patched = new Request(raw.url, { method: raw.method, headers, body: '{}' });
    (c.req as { raw: Request }).raw = patched;
  }
  await next();
}

type Deps = {
  auth: AuthService;
  tokenService: TokenService;
  config: AppConfig;
};

export function createAuthRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const usersView = requirePermission('users', 'view');
  const usersCreate = requirePermission('users', 'create');
  const usersUpdate = requirePermission('users', 'update');

  const loginRoute = createRoute({
    method: 'post',
    path: '/auth/login',
    tags: ['auth'],
    summary: 'Login username & password',
    request: { body: { required: true, ...jsonContent(loginRequestSchema) } },
    responses: {
      200: { description: 'Login berhasil', ...jsonContent(okResponseSchema(loginResponseSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      429: errorResponses[429],
    },
  });

  app.openapi(loginRoute, async (c) => {
    const input = c.req.valid('json');
    const result = await deps.auth.login(input, getClientIp(c, deps.config));
    const client =
      input.client ?? (c.req.header('x-client-type')?.toLowerCase() === 'web' ? 'web' : 'mobile');
    if (client === 'web') {
      setCookie(c, REFRESH_COOKIE, result.refresh_token, {
        httpOnly: true,
        secure: deps.config.cookieSecure,
        sameSite: 'Lax',
        path: REFRESH_COOKIE_PATH,
        maxAge: deps.config.refreshTokenTtlDays * 24 * 60 * 60,
      });
    }
    return c.json({ data: result }, 200);
  });

  app.use('/auth/refresh', acceptEmptyJsonBody);
  app.use('/auth/logout', acceptEmptyJsonBody);

  const refreshRoute = createRoute({
    method: 'post',
    path: '/auth/refresh',
    tags: ['auth'],
    summary: 'Rotasi access token & refresh token',
    request: { body: { required: false, ...jsonContent(refreshRequestSchema) } },
    responses: {
      200: { description: 'Token baru', ...jsonContent(okResponseSchema(refreshResponseSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
    },
  });

  app.openapi(refreshRoute, async (c) => {
    const body = c.req.valid('json') ?? {};
    const cookieToken = getCookie(c, REFRESH_COOKIE);
    const rawToken = body.refresh_token ?? cookieToken;
    if (!rawToken) throw appError.unauthorized('Refresh token tidak ditemukan.');
    const session = await deps.auth.refresh(rawToken);
    if (cookieToken || c.req.header('x-client-type')?.toLowerCase() === 'web') {
      setCookie(c, REFRESH_COOKIE, session.refresh_token, {
        httpOnly: true,
        secure: deps.config.cookieSecure,
        sameSite: 'Lax',
        path: REFRESH_COOKIE_PATH,
        maxAge: deps.config.refreshTokenTtlDays * 24 * 60 * 60,
      });
    }
    return c.json({ data: session }, 200);
  });

  const logoutRoute = createRoute({
    method: 'post',
    path: '/auth/logout',
    tags: ['auth'],
    summary: 'Cabut refresh token & hapus cookie sesi web',
    request: { body: { required: false, ...jsonContent(logoutRequestSchema) } },
    responses: {
      200: {
        description: 'Logout berhasil',
        ...jsonContent(okResponseSchema(z.object({ logged_out: z.literal(true) }))),
      },
    },
  });

  app.openapi(logoutRoute, async (c) => {
    const body = c.req.valid('json') ?? {};
    const rawToken = body.refresh_token ?? getCookie(c, REFRESH_COOKIE) ?? null;
    const result = await deps.auth.logout(rawToken);
    deleteCookie(c, REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
    deleteCookie(c, REFRESH_COOKIE, { path: '/' });
    return c.json({ data: result }, 200);
  });

  const meRoute = createRoute({
    method: 'get',
    path: '/auth/me',
    tags: ['auth'],
    summary: 'Profil pengguna yang sedang login',
    middleware: [authMiddleware] as const,
    security,
    responses: {
      200: { description: 'Profil pengguna', ...jsonContent(okResponseSchema(meResponseSchema)) },
      401: errorResponses[401],
    },
  });

  app.openapi(meRoute, async (c) => {
    const auth = c.get('auth');
    const user = await deps.auth.me(auth.id);
    return c.json({ data: user }, 200);
  });

  const changePasswordRoute = createRoute({
    method: 'post',
    path: '/auth/change-password',
    tags: ['auth'],
    summary: 'Ubah kata sandi akun yang sedang login',
    middleware: [authMiddleware] as const,
    security,
    request: { body: { required: true, ...jsonContent(changePasswordRequestSchema) } },
    responses: {
      200: {
        description: 'Kata sandi berhasil diubah',
        ...jsonContent(okResponseSchema(changePasswordResponseSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
    },
  });

  app.openapi(changePasswordRoute, async (c) => {
    const auth = c.get('auth');
    const input = c.req.valid('json');
    const result = await deps.auth.changePassword(auth.id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: result }, 200);
  });

  const listUsersRoute = createRoute({
    method: 'get',
    path: '/users',
    tags: ['users'],
    summary: 'Daftar akun pengguna',
    middleware: [authMiddleware, usersView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        role: z.string().trim().min(1).max(64).optional(),
        role_id: z.string().uuid().optional(),
        is_active: z.enum(['true', 'false']).optional(),
        q: z.string().trim().max(100).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar pengguna', ...jsonContent(paginatedResponseSchema(userSchema)) },
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(listUsersRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const result = await deps.auth.listUsers(
      {
        role: query.role,
        roleId: query.role_id,
        isActive: query.is_active === undefined ? undefined : query.is_active === 'true',
        q: query.q,
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json(
      { data: result.rows, meta: paginationMeta(pagination, result.total) },
      200,
    );
  });

  const createUserRoute = createRoute({
    method: 'post',
    path: '/users',
    tags: ['users'],
    summary: 'Buat akun pengguna baru dengan peran yang dipilih',
    middleware: [authMiddleware, usersCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createUserSchema) } },
    responses: {
      201: { description: 'Akun baru', ...jsonContent(okResponseSchema(userSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      409: errorResponses[409],
    },
  });

  app.openapi(createUserRoute, async (c) => {
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const user = await deps.auth.createUser(actor, input, { ipAddress: getClientIp(c, deps.config) });
    return c.json({ data: user }, 201);
  });

  const updateUserRoute = createRoute({
    method: 'patch',
    path: '/users/{id}',
    tags: ['users'],
    summary: 'Ubah akun pengguna',
    middleware: [authMiddleware, usersUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateUserSchema) },
    },
    responses: {
      200: { description: 'Akun terbaru', ...jsonContent(okResponseSchema(userSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
    },
  });

  app.openapi(updateUserRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const user = await deps.auth.updateUser(actor, id, input, { ipAddress: getClientIp(c, deps.config) });
    return c.json({ data: user }, 200);
  });

  return app;
}
