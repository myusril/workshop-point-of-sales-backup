import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import type { Services } from './container';
import { AppError, appError, errorEnvelope } from './lib/errors';
import { makeDefaultHook } from './lib/validation';
import { createRequestLogger } from './middleware/request-logger';
import { createAuthRoutes } from './modules/auth/routes';
import { createRoleRoutes } from './modules/auth/role-routes';
import { createCatalogRoutes } from './modules/catalog/routes';
import { createCrmRoutes } from './modules/crm/routes';
import { createHealthRoutes } from './modules/health/routes';
import { createPosRoutes } from './modules/pos/routes';
import { createReportsRoutes } from './modules/reports/routes';
import { createSystemRoutes } from './modules/system/routes';
import { createAuditRoutes } from './modules/system/audit-routes';
import type { AppEnv } from './types';

export function createApp(services: Services) {
  const app = new OpenAPIHono<AppEnv>({ defaultHook: makeDefaultHook() });
  const { config } = services;

  const allowAllOrigins = config.corsOrigins.includes('*');
  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return undefined;
        if (allowAllOrigins) return origin;
        return config.corsOrigins.includes(origin) ? origin : undefined;
      },
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: [
        'Content-Type',
        'Authorization',
        'Idempotency-Key',
        'X-Client-Type',
        'X-Request-Id',
      ],
      credentials: true,
      maxAge: 86400,
    }),
  );
  app.use('*', createRequestLogger(services.logger));

  app.onError((error, c) => {
    if (error instanceof AppError) {
      if (error.status >= 500) {
        services.logger.error({ error: error.message, code: error.code }, 'request failed');
      }
      return c.json(errorEnvelope(error), error.status as 400);
    }
    services.logger.error(
      { error: error.message, stack: error.stack },
      'unhandled error while processing request',
    );
    return c.json(errorEnvelope(appError.internal()), 500);
  });

  app.notFound((c) => c.json(errorEnvelope(appError.notFound('Endpoint tidak ditemukan.')), 404));

  const moduleApps = [
    createHealthRoutes(services),
    createAuthRoutes(services),
    createRoleRoutes(services),
    createSystemRoutes(services),
    createAuditRoutes(services),
    createCatalogRoutes(services),
    createCrmRoutes(services),
    createPosRoutes(services),
    createReportsRoutes(services),
  ];

  for (const moduleApp of moduleApps) {
    app.route('/api/v1', moduleApp);
  }

  app.get('/openapi.json', (c) => {
    const paths: Record<string, unknown> = {};
    for (const moduleApp of moduleApps) {
      const doc = moduleApp.getOpenAPIDocument({
        openapi: '3.1.0',
        info: {
          title: 'AutoPOS API',
          version: '1.0.0',
          description: 'REST API AutoPOS — Hono + Drizzle ORM + PostgreSQL',
        },
      });
      Object.assign(paths, doc.paths);
    }
    return c.json({
      openapi: '3.1.0',
      info: {
        title: 'AutoPOS API',
        version: '1.0.0',
        description: 'REST API AutoPOS — Hono + Drizzle ORM + PostgreSQL',
      },
      servers: [{ url: '/api/v1' }],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
      paths,
    });
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;
