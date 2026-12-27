import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { errorResponses, jsonContent, okResponseSchema, security } from '../../lib/openapi';
import { isDateOnlyValue } from '../../lib/validation';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import { dashboardResponseSchema, salesReportResponseSchema } from './dto';
import type { ReportsService } from './service';

type Deps = {
  auth: AuthService;
  tokenService: TokenService;
  reports: ReportsService;
};

const dateOnlyQuery = z
  .string()
  .refine((value) => isDateOnlyValue(value), { message: 'Tanggal harus berformat YYYY-MM-DD' });

export function createReportsRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const reportsView = requirePermission('reports', 'view');

  const dashboardRoute = createRoute({
    method: 'get',
    path: '/reports/dashboard',
    tags: ['reports'],
    summary: 'Dashboard ringkas (owner)',
    middleware: [authMiddleware, reportsView] as const,
    security,
    request: {
      query: z.object({
        date: dateOnlyQuery.optional(),
      }),
    },
    responses: {
      200: {
        description: 'Ringkasan dashboard',
        ...jsonContent(okResponseSchema(dashboardResponseSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(dashboardRoute, async (c) => {
    const query = c.req.valid('query');
    const result = await deps.reports.dashboard(query.date);
    return c.json({ data: result }, 200);
  });

  const salesRoute = createRoute({
    method: 'get',
    path: '/reports/sales',
    tags: ['reports'],
    summary: 'Laporan penjualan & estimasi laba kotor (owner)',
    middleware: [authMiddleware, reportsView] as const,
    security,
    request: {
      query: z.object({
        from: dateOnlyQuery,
        to: dateOnlyQuery,
      }),
    },
    responses: {
      200: {
        description: 'Laporan penjualan',
        ...jsonContent(okResponseSchema(salesReportResponseSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(salesRoute, async (c) => {
    const query = c.req.valid('query');
    const result = await deps.reports.salesReport(query.from, query.to);
    return c.json({ data: result }, 200);
  });

  return app;
}
