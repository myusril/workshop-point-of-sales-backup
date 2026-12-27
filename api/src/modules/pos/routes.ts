import type { AppConfig } from '../../env';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { appError } from '../../lib/errors';
import { errorResponses, jsonContent, okResponseSchema, paginatedResponseSchema, security } from '../../lib/openapi';
import { paginationMeta, paginationQuery, resolvePagination } from '../../lib/http';
import { getClientIp } from '../../lib/request';
import { parseFilterBoundary } from '../../lib/time';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import {
  createTransactionSchema,
  paymentMethodSchema,
  transactionDetailSchema,
  transactionListItemSchema,
  transactionStatusSchema,
  voidTransactionResponseSchema,
  voidTransactionSchema,
} from './dto';
import type { PosService } from './service';

type Deps = {
  config: AppConfig;
  auth: AuthService;
  tokenService: TokenService;
  pos: PosService;
};

function parseBoundary(value: string | undefined, edge: 'from' | 'to') {
  if (!value) return undefined;
  try {
    return parseFilterBoundary(value, edge);
  } catch {
    throw appError.validation(`Parameter ${edge} bukan tanggal yang valid.`, [{ field: edge }]);
  }
}

export function createPosRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const transactionsView = requirePermission('transactions', 'view');
  const transactionsCreate = requirePermission('transactions', 'create');
  const transactionsDelete = requirePermission('transactions', 'delete');

  const listRoute = createRoute({
    method: 'get',
    path: '/transactions',
    tags: ['pos'],
    summary: 'Riwayat transaksi',
    middleware: [authMiddleware, transactionsView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        from: z.string().optional(),
        to: z.string().optional(),
        payment_method: paymentMethodSchema.optional(),
        status: transactionStatusSchema.optional(),
        customer_id: z.string().uuid().optional(),
        vehicle_id: z.string().uuid().optional(),
        q: z.string().trim().max(100).optional(),
      }),
    },
    responses: {
      200: {
        description: 'Daftar transaksi',
        ...jsonContent(paginatedResponseSchema(transactionListItemSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
    },
  });

  app.openapi(listRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const from = parseBoundary(query.from, 'from');
    const toExclusive = parseBoundary(query.to, 'to');
    const result = await deps.pos.listTransactions(
      {
        from,
        toExclusive,
        paymentMethod: query.payment_method,
        status: query.status,
        customerId: query.customer_id,
        vehicleId: query.vehicle_id,
        q: query.q,
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const detailRoute = createRoute({
    method: 'get',
    path: '/transactions/{id}',
    tags: ['pos'],
    summary: 'Detail transaksi siap cetak nota',
    middleware: [authMiddleware, transactionsView] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: 'Detail transaksi', ...jsonContent(okResponseSchema(transactionDetailSchema)) },
      401: errorResponses[401],
      404: errorResponses[404],
    },
  });

  app.openapi(detailRoute, async (c) => {
    const { id } = c.req.valid('param');
    const detail = await deps.pos.getTransactionDetail(id, c.get('auth').roleCode);
    return c.json({ data: detail }, 200);
  });

  const createRouteDef = createRoute({
    method: 'post',
    path: '/transactions',
    tags: ['pos'],
    summary: 'Buat transaksi POS (mendukung Idempotency-Key)',
    description:
      'Header opsional `Idempotency-Key` (maks. 64 karakter). Replay payload identik mengembalikan 200 dengan transaksi lama; payload berbeda mengembalikan 409 IDEMPOTENCY_CONFLICT.',
    middleware: [authMiddleware, transactionsCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createTransactionSchema) } },
    responses: {
      200: {
        description: 'Replay idempotent transaksi yang sudah tersimpan',
        ...jsonContent(okResponseSchema(transactionDetailSchema)),
      },
      201: {
        description: 'Transaksi baru berhasil dibuat',
        ...jsonContent(okResponseSchema(transactionDetailSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      409: errorResponses[409],
      422: errorResponses[422],
    },
  });

  app.openapi(createRouteDef, async (c) => {
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const result = await deps.pos.createTransaction(actor, input, c.req.header('idempotency-key'), {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: result.transaction }, result.created ? 201 : 200);
  });

  const voidRoute = createRoute({
    method: 'post',
    path: '/transactions/{id}/void',
    tags: ['pos'],
    summary: 'Void transaksi & kembalikan stok sparepart',
    middleware: [authMiddleware, transactionsDelete] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(voidTransactionSchema) },
    },
    responses: {
      200: {
        description: 'Transaksi dibatalkan',
        ...jsonContent(okResponseSchema(voidTransactionResponseSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(voidRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const result = await deps.pos.voidTransaction(c.get('auth'), id, input.void_reason, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: result }, 200);
  });

  return app;
}
