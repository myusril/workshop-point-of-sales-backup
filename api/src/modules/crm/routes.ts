import type { AppConfig } from '../../env';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { errorResponses, jsonContent, okResponseSchema, paginatedResponseSchema, security } from '../../lib/openapi';
import { paginationMeta, paginationQuery, resolvePagination } from '../../lib/http';
import { getClientIp } from '../../lib/request';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import {
  createCustomerSchema,
  createVehicleSchema,
  customerDetailSchema,
  customerSchema,
  updateCustomerSchema,
  updateVehicleSchema,
  vehicleDetailSchema,
  vehicleHistorySchema,
  vehicleListItemSchema,
} from './dto';
import type { CrmService } from './service';

type Deps = {
  config: AppConfig;
  auth: AuthService;
  tokenService: TokenService;
  crm: CrmService;
};

export function createCrmRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const customersView = requirePermission('customers', 'view');
  const customersCreate = requirePermission('customers', 'create');
  const customersUpdate = requirePermission('customers', 'update');

  const listCustomersRoute = createRoute({
    method: 'get',
    path: '/customers',
    tags: ['crm'],
    summary: 'Daftar pelanggan dengan pencarian plat/nama/HP',
    middleware: [authMiddleware, customersView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        q: z.string().trim().max(100).optional(),
        is_active: z.enum(['true', 'false']).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar pelanggan', ...jsonContent(paginatedResponseSchema(customerSchema)) },
      401: errorResponses[401],
    },
  });

  app.openapi(listCustomersRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const result = await deps.crm.listCustomers(
      {
        q: query.q,
        isActive: query.is_active === undefined ? undefined : query.is_active === 'true',
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const getCustomerRoute = createRoute({
    method: 'get',
    path: '/customers/{id}',
    tags: ['crm'],
    summary: 'Detail pelanggan beserta kendaraan',
    middleware: [authMiddleware, customersView] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: 'Detail pelanggan', ...jsonContent(okResponseSchema(customerDetailSchema)) },
      401: errorResponses[401],
      404: errorResponses[404],
    },
  });

  app.openapi(getCustomerRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json({ data: await deps.crm.getCustomer(id) }, 200);
  });

  const createCustomerRoute = createRoute({
    method: 'post',
    path: '/customers',
    tags: ['crm'],
    summary: 'Tambah pelanggan (opsional sekaligus kendaraan pertama)',
    middleware: [authMiddleware, customersCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createCustomerSchema) } },
    responses: {
      201: { description: 'Pelanggan baru', ...jsonContent(okResponseSchema(customerDetailSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      409: errorResponses[409],
    },
  });

  app.openapi(createCustomerRoute, async (c) => {
    const input = c.req.valid('json');
    const customer = await deps.crm.createCustomer(c.get('auth').id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: customer }, 201);
  });

  const updateCustomerRoute = createRoute({
    method: 'patch',
    path: '/customers/{id}',
    tags: ['crm'],
    summary: 'Ubah pelanggan',
    middleware: [authMiddleware, customersUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateCustomerSchema) },
    },
    responses: {
      200: { description: 'Pelanggan terbaru', ...jsonContent(okResponseSchema(customerDetailSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      404: errorResponses[404],
    },
  });

  app.openapi(updateCustomerRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const customer = await deps.crm.updateCustomer(c.get('auth').id, id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: customer }, 200);
  });

  const listVehiclesRoute = createRoute({
    method: 'get',
    path: '/vehicles',
    tags: ['crm'],
    summary: 'Daftar/cari kendaraan',
    middleware: [authMiddleware, customersView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        q: z.string().trim().max(100).optional(),
        customer_id: z.string().uuid().optional(),
        is_active: z.enum(['true', 'false']).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar kendaraan', ...jsonContent(paginatedResponseSchema(vehicleListItemSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
    },
  });

  app.openapi(listVehiclesRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const result = await deps.crm.listVehicles(
      {
        q: query.q,
        customerId: query.customer_id,
        isActive: query.is_active === undefined ? undefined : query.is_active === 'true',
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const getVehicleRoute = createRoute({
    method: 'get',
    path: '/vehicles/{id}',
    tags: ['crm'],
    summary: 'Detail kendaraan',
    middleware: [authMiddleware, customersView] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: 'Detail kendaraan', ...jsonContent(okResponseSchema(vehicleDetailSchema)) },
      401: errorResponses[401],
      404: errorResponses[404],
    },
  });

  app.openapi(getVehicleRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json({ data: await deps.crm.getVehicle(id) }, 200);
  });

  const createVehicleRoute = createRoute({
    method: 'post',
    path: '/vehicles',
    tags: ['crm'],
    summary: 'Tambah kendaraan untuk pelanggan',
    middleware: [authMiddleware, customersCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createVehicleSchema) } },
    responses: {
      201: { description: 'Kendaraan baru', ...jsonContent(okResponseSchema(vehicleDetailSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      409: errorResponses[409],
    },
  });

  app.openapi(createVehicleRoute, async (c) => {
    const input = c.req.valid('json');
    const vehicle = await deps.crm.createVehicle(c.get('auth').id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    const detail = await deps.crm.getVehicle(vehicle.id);
    return c.json({ data: detail }, 201);
  });

  const updateVehicleRoute = createRoute({
    method: 'patch',
    path: '/vehicles/{id}',
    tags: ['crm'],
    summary: 'Ubah kendaraan',
    middleware: [authMiddleware, customersUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateVehicleSchema) },
    },
    responses: {
      200: { description: 'Kendaraan terbaru', ...jsonContent(okResponseSchema(vehicleDetailSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(updateVehicleRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    await deps.crm.updateVehicle(c.get('auth').id, id, input, { ipAddress: getClientIp(c, deps.config) });
    const detail = await deps.crm.getVehicle(id);
    return c.json({ data: detail }, 200);
  });

  const historyRoute = createRoute({
    method: 'get',
    path: '/vehicles/{id}/history',
    tags: ['crm'],
    summary: 'Riwayat transaksi & pengerjaan per kendaraan',
    middleware: [authMiddleware, customersView] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      query: paginationQuery.extend({
        include_voided: z.enum(['true', 'false']).default('true'),
      }),
    },
    responses: {
      200: { description: 'Riwayat kendaraan', ...jsonContent(okResponseSchema(vehicleHistorySchema)) },
      401: errorResponses[401],
      404: errorResponses[404],
    },
  });

  app.openapi(historyRoute, async (c) => {
    const { id } = c.req.valid('param');
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const history = await deps.crm.getVehicleHistory(id, {
      includeVoided: query.include_voided !== 'false',
      limit: pagination.limit,
      offset: pagination.offset,
    });
    return c.json(
      {
        data: {
          vehicle: history.vehicle,
          summary: history.summary,
          transactions: history.transactions,
        },
        meta: paginationMeta(pagination, history.total),
      },
      200,
    );
  });

  return app;
}
