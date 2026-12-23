import { createMiddleware } from 'hono/factory';
import type { AuthService } from '../modules/auth/service';
import { appError } from '../lib/errors';
import type { TokenService } from '../lib/tokens';
import type { AppEnv, UserRole } from '../types';

export function createAuthMiddleware(deps: { auth: AuthService; tokenService: TokenService }) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const header = c.req.header('authorization');
    if (!header || !header.toLowerCase().startsWith('bearer ')) {
      throw appError.unauthorized('Token akses diperlukan.');
    }
    const token = header.slice(7).trim();
    if (!token) throw appError.unauthorized('Token akses diperlukan.');
    const payload = await deps.tokenService.verifyAccessToken(token);
    const user = await deps.auth.getAuthUser(payload.sub);
    if (!user) throw appError.unauthorized('Akun tidak aktif atau tidak ditemukan.');
    c.set('auth', user);
    await next();
  });
}

export function requireRole(...roles: UserRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get('auth');
    if (!user || !roles.includes(user.role)) {
      throw appError.forbidden();
    }
    await next();
  });
}
