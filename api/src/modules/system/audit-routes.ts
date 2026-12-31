import type { AppConfig } from '../../env';
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { appError } from '../../lib/errors';
import {
  errorResponses,
  jsonContent,
  okResponseSchema,
  paginatedResponseSchema,
  security,
} from '../../lib/openapi';
import { paginationMeta, resolvePagination } from '../../lib/http';
import { parseFilterBoundary } from '../../lib/time';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import {
  auditActorOptionSchema,
  auditActorQuerySchema,
  auditFilterOptionsSchema,
  auditLogItemSchema,
  auditLogListQuerySchema,
} from './audit-dto';
import type { AuditService } from './audit-service';

type Deps = {
  config: AppConfig;
  auth: AuthService;
  tokenService: TokenService;
  audit: AuditService;
};

function parseBoundary(value: string | undefined, edge: 'from' | 'to') {
  if (!value) return undefined;
  try {
    return parseFilterBoundary(value, edge);
  } catch {
    throw appError.validation(`Parameter ${edge} bukan tanggal yang valid.`, [{ field: edge }]);
  }
}

export function createAuditRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const auditLogsRead = requirePermission('audit_logs', 'view');

  const listRoute = createRoute({
    method: 'get',
    path: '/audit-logs',
    tags: ['audit'],
    summary: 'Riwayat log aktivitas pengguna',
    middleware: [authMiddleware, auditLogsRead] as const,
    security,
    request: { query: auditLogListQuerySchema },
    responses: {
      200: {
        description: 'Daftar log aktivitas',
        ...jsonContent(paginatedResponseSchema(auditLogItemSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(listRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const from = parseBoundary(query.from, 'from');
    const toExclusive = parseBoundary(query.to, 'to');
    const result = await deps.audit.listAuditLogs(
      {
        from,
        toExclusive,
        actorId: query.actor_id,
        module: query.module,
        entityType: query.entity_type,
        action: query.action,
        q: query.q,
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const actorsRoute = createRoute({
    method: 'get',
    path: '/audit-logs/actors',
    tags: ['audit'],
    summary: 'Cari pengguna pelaku untuk dropdown filter',
    middleware: [authMiddleware, auditLogsRead] as const,
    security,
    request: { query: auditActorQuerySchema },
    responses: {
      200: {
        description: 'Daftar pengguna pelaku',
        ...jsonContent(okResponseSchema(auditActorOptionSchema.array())),
      },
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(actorsRoute, async (c) => {
    const query = c.req.valid('query');
    const actors = await deps.audit.listActors({ q: query.q, limit: query.limit });
    return c.json({ data: actors }, 200);
  });

  const optionsRoute = createRoute({
    method: 'get',
    path: '/audit-logs/options',
    tags: ['audit'],
    summary: 'Opsi filter modul, aksi, dan pengguna log aktivitas',
    middleware: [authMiddleware, auditLogsRead] as const,
    security,
    responses: {
      200: {
        description: 'Opsi filter log aktivitas',
        ...jsonContent(okResponseSchema(auditFilterOptionsSchema)),
      },
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(optionsRoute, async (c) => {
    return c.json({ data: await deps.audit.getFilterOptions() }, 200);
  });

  return app;
}
