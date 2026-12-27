import type { AppConfig } from '../../env';
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { errorResponses, jsonContent, okResponseSchema, security } from '../../lib/openapi';
import { getClientIp } from '../../lib/request';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import { settingsSchema, updateSettingsSchema } from './dto';
import type { SystemService } from './service';

type Deps = {
  config: AppConfig;
  auth: AuthService;
  tokenService: TokenService;
  system: SystemService;
};

export function createSystemRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const settingsView = requirePermission('settings', 'view');
  const settingsUpdate = requirePermission('settings', 'update');

  const getSettingsRoute = createRoute({
    method: 'get',
    path: '/settings',
    tags: ['system'],
    summary: 'Profil bengkel & konfigurasi nota',
    middleware: [authMiddleware, settingsView] as const,
    security,
    responses: {
      200: { description: 'Pengaturan bengkel', ...jsonContent(okResponseSchema(settingsSchema)) },
      401: errorResponses[401],
    },
  });

  app.openapi(getSettingsRoute, async (c) => {
    const settingsDto = await deps.system.getSettings();
    return c.json({ data: settingsDto }, 200);
  });

  const updateSettingsRoute = createRoute({
    method: 'patch',
    path: '/settings',
    tags: ['system'],
    summary: 'Ubah pengaturan bengkel (owner)',
    middleware: [authMiddleware, settingsUpdate] as const,
    security,
    request: { body: { required: true, ...jsonContent(updateSettingsSchema) } },
    responses: {
      200: { description: 'Pengaturan terbaru', ...jsonContent(okResponseSchema(settingsSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(updateSettingsRoute, async (c) => {
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const updated = await deps.system.updateSettings(actor.id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: updated }, 200);
  });

  return app;
}
