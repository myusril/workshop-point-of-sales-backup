import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { errorResponses, jsonContent, okResponseSchema, security } from '../../lib/openapi';
import { isDateOnlyValue } from '../../lib/validation';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import { dashboardResponseSchema, salesReportResponseSchema } from './dto';
import { buildSalesPdf } from './export/pdf';
import { salesReportFileName } from './export/shared';
import { buildSalesWorkbook } from './export/xlsx';
import type { ReportsService } from './service';

type Deps = {
  auth: AuthService;
  tokenService: TokenService;
  reports: ReportsService;
};

const dateOnlyQuery = z
  .string()
  .refine((value) => isDateOnlyValue(value), { message: 'Tanggal harus berformat YYYY-MM-DD' });

const salesRangeQuery = z.object({
  from: dateOnlyQuery,
  to: dateOnlyQuery,
});

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF_MIME = 'application/pdf';
const binaryContent = (mime: string, description: string) => ({
  content: {
    [mime]: {
      schema: z.string().openapi({ description, format: 'binary' }),
    },
  },
});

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
      query: salesRangeQuery,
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

  const salesXlsxRoute = createRoute({
    method: 'get',
    path: '/reports/sales/export/xlsx',
    tags: ['reports'],
    summary: 'Ekspor laporan penjualan ke Excel (.xlsx) (owner)',
    middleware: [authMiddleware, reportsView] as const,
    security,
    request: {
      query: salesRangeQuery,
    },
    responses: {
      200: {
        description: 'Berkas Excel (.xlsx) laporan penjualan',
        ...binaryContent(XLSX_MIME, 'Berkas Excel .xlsx'),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(salesXlsxRoute, async (c) => {
    const query = c.req.valid('query');
    const context = await deps.reports.exportContext(query.from, query.to);
    const buffer = await buildSalesWorkbook(context);
    const filename = salesReportFileName(context.report, 'xlsx');
    return c.body(new Uint8Array(buffer), 200, {
      'Content-Type': XLSX_MIME,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
  });

  const salesPdfRoute = createRoute({
    method: 'get',
    path: '/reports/sales/export/pdf',
    tags: ['reports'],
    summary: 'Ekspor laporan penjualan ke PDF A4 (owner)',
    middleware: [authMiddleware, reportsView] as const,
    security,
    request: {
      query: salesRangeQuery,
    },
    responses: {
      200: {
        description: 'Berkas PDF A4 laporan penjualan',
        ...binaryContent(PDF_MIME, 'Berkas PDF A4'),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(salesPdfRoute, async (c) => {
    const query = c.req.valid('query');
    const context = await deps.reports.exportContext(query.from, query.to);
    const buffer = await buildSalesPdf(context);
    const filename = salesReportFileName(context.report, 'pdf');
    return c.body(new Uint8Array(buffer), 200, {
      'Content-Type': PDF_MIME,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
  });

  return app;
}
