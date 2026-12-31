import type { AppConfig } from '../../env';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { errorResponses, jsonContent, okResponseSchema, paginatedResponseSchema, security } from '../../lib/openapi';
import { paginationMeta, paginationQuery, resolvePagination } from '../../lib/http';
import { getClientIp } from '../../lib/request';
import { wibDayStart, wibNextDayStart } from '../../lib/time';
import { isDateOnlyValue } from '../../lib/validation';
import { createAuthMiddleware, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { AuthService } from '../auth/service';
import type { TokenService } from '../../lib/tokens';
import {
  catalogItemSchema,
  catalogItemTypeSchema,
  categorySchema,
  categoryTypeSchema,
  createCatalogItemSchema,
  createCategorySchema,
  createStockInSchema,
  createSupplierSchema,
  deleteSupplierResponseSchema,
  stockInReceiptDetailSchema,
  stockInReceiptSchema,
  supplierSchema,
  updateCatalogItemSchema,
  updateCatalogStatusSchema,
  updateCategorySchema,
  updateSupplierSchema,
} from './dto';
import type { CatalogService } from './service';

type Deps = {
  config: AppConfig;
  auth: AuthService;
  tokenService: TokenService;
  catalog: CatalogService;
};

const dateQuery = z
  .string()
  .refine((value) => isDateOnlyValue(value), { message: 'Tanggal harus berformat YYYY-MM-DD' });

export function createCatalogRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const catalogView = requirePermission('catalog', 'view');
  const catalogCreate = requirePermission('catalog', 'create');
  const catalogUpdate = requirePermission('catalog', 'update');
  const suppliersView = requirePermission('suppliers', 'view');
  const suppliersCreate = requirePermission('suppliers', 'create');
  const suppliersUpdate = requirePermission('suppliers', 'update');
  const suppliersDelete = requirePermission('suppliers', 'delete');
  const stockInView = requirePermission('stock_in', 'view');
  const stockInCreate = requirePermission('stock_in', 'create');

  const listCategoriesRoute = createRoute({
    method: 'get',
    path: '/categories',
    tags: ['catalog'],
    summary: 'Daftar kategori jasa/sparepart',
    middleware: [authMiddleware, catalogView] as const,
    security,
    request: {
      query: z.object({
        type: categoryTypeSchema.optional(),
        is_active: z.enum(['true', 'false']).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar kategori', ...jsonContent(okResponseSchema(z.array(categorySchema))) },
      401: errorResponses[401],
    },
  });

  app.openapi(listCategoriesRoute, async (c) => {
    const query = c.req.valid('query');
    const rows = await deps.catalog.listCategories({
      type: query.type,
      isActive: query.is_active === undefined ? undefined : query.is_active === 'true',
    });
    return c.json({ data: rows }, 200);
  });

  const createCategoryRoute = createRoute({
    method: 'post',
    path: '/categories',
    tags: ['catalog'],
    summary: 'Buat kategori',
    middleware: [authMiddleware, catalogCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createCategorySchema) } },
    responses: {
      201: { description: 'Kategori baru', ...jsonContent(okResponseSchema(categorySchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      409: errorResponses[409],
    },
  });

  app.openapi(createCategoryRoute, async (c) => {
    const input = c.req.valid('json');
    const row = await deps.catalog.createCategory(c.get('auth').id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: row }, 201);
  });

  const updateCategoryRoute = createRoute({
    method: 'patch',
    path: '/categories/{id}',
    tags: ['catalog'],
    summary: 'Ubah kategori',
    middleware: [authMiddleware, catalogUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateCategorySchema) },
    },
    responses: {
      200: { description: 'Kategori terbaru', ...jsonContent(okResponseSchema(categorySchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(updateCategoryRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const row = await deps.catalog.updateCategory(c.get('auth').id, id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: row }, 200);
  });

  const listItemsRoute = createRoute({
    method: 'get',
    path: '/catalog-items',
    tags: ['catalog'],
    summary: 'Daftar jasa & sparepart',
    middleware: [authMiddleware, catalogView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        q: z.string().trim().max(100).optional(),
        type: catalogItemTypeSchema.optional(),
        category_id: z.string().uuid().optional(),
        is_active: z.enum(['true', 'false']).optional(),
        low_stock: z.enum(['true', 'false']).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar item katalog', ...jsonContent(paginatedResponseSchema(catalogItemSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
    },
  });

  app.openapi(listItemsRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const result = await deps.catalog.listCatalogItems(
      {
        q: query.q,
        type: query.type,
        categoryId: query.category_id,
        isActive: query.is_active === undefined ? undefined : query.is_active === 'true',
        lowStock: query.low_stock === 'true',
      },
      c.get('auth').roleCode,
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const getItemRoute = createRoute({
    method: 'get',
    path: '/catalog-items/{id}',
    tags: ['catalog'],
    summary: 'Detail item katalog',
    middleware: [authMiddleware, catalogView] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: 'Detail item', ...jsonContent(okResponseSchema(catalogItemSchema)) },
      401: errorResponses[401],
      404: errorResponses[404],
    },
  });

  app.openapi(getItemRoute, async (c) => {
    const { id } = c.req.valid('param');
    const item = await deps.catalog.getCatalogItem(id, c.get('auth').roleCode);
    return c.json({ data: item }, 200);
  });

  const createItemRoute = createRoute({
    method: 'post',
    path: '/catalog-items',
    tags: ['catalog'],
    summary: 'Buat item katalog',
    middleware: [authMiddleware, catalogCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createCatalogItemSchema) } },
    responses: {
      201: { description: 'Item baru', ...jsonContent(okResponseSchema(catalogItemSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      409: errorResponses[409],
    },
  });

  app.openapi(createItemRoute, async (c) => {
    const input = c.req.valid('json');
    const item = await deps.catalog.createCatalogItem(c.get('auth').id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: item }, 201);
  });

  const updateItemRoute = createRoute({
    method: 'patch',
    path: '/catalog-items/{id}',
    tags: ['catalog'],
    summary: 'Ubah item katalog',
    middleware: [authMiddleware, catalogUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateCatalogItemSchema) },
    },
    responses: {
      200: { description: 'Item terbaru', ...jsonContent(okResponseSchema(catalogItemSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(updateItemRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const item = await deps.catalog.updateCatalogItem(c.get('auth').id, id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: item }, 200);
  });

  const updateStatusRoute = createRoute({
    method: 'patch',
    path: '/catalog-items/{id}/status',
    tags: ['catalog'],
    summary: 'Aktifkan/nonaktifkan item katalog',
    middleware: [authMiddleware, catalogUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateCatalogStatusSchema) },
    },
    responses: {
      200: {
        description: 'Status terbaru',
        ...jsonContent(
          okResponseSchema(z.object({ id: z.string(), is_active: z.boolean() })),
        ),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
    },
  });

  app.openapi(updateStatusRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const result = await deps.catalog.updateCatalogItemStatus(c.get('auth').id, id, input.is_active, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: result }, 200);
  });

  const listSuppliersRoute = createRoute({
    method: 'get',
    path: '/suppliers',
    tags: ['catalog'],
    summary: 'Daftar supplier',
    middleware: [authMiddleware, suppliersView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        search: z.string().trim().max(100).optional(),
        active: z.enum(['true', 'false']).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar supplier', ...jsonContent(paginatedResponseSchema(supplierSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(listSuppliersRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const result = await deps.catalog.listSuppliers(
      {
        search: query.search,
        isActive: query.active === undefined ? undefined : query.active === 'true',
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const createSupplierRoute = createRoute({
    method: 'post',
    path: '/suppliers',
    tags: ['catalog'],
    summary: 'Buat supplier',
    middleware: [authMiddleware, suppliersCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createSupplierSchema) } },
    responses: {
      201: { description: 'Supplier baru', ...jsonContent(okResponseSchema(supplierSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      409: errorResponses[409],
    },
  });

  app.openapi(createSupplierRoute, async (c) => {
    const input = c.req.valid('json');
    const row = await deps.catalog.createSupplier(c.get('auth').id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: row }, 201);
  });

  const updateSupplierRoute = createRoute({
    method: 'patch',
    path: '/suppliers/{id}',
    tags: ['catalog'],
    summary: 'Ubah supplier',
    middleware: [authMiddleware, suppliersUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateSupplierSchema) },
    },
    responses: {
      200: { description: 'Supplier terbaru', ...jsonContent(okResponseSchema(supplierSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(updateSupplierRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const row = await deps.catalog.updateSupplier(c.get('auth').id, id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: row }, 200);
  });

  const deleteSupplierRoute = createRoute({
    method: 'delete',
    path: '/suppliers/{id}',
    tags: ['catalog'],
    summary: 'Hapus/nonaktifkan supplier',
    middleware: [authMiddleware, suppliersDelete] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Hasil hapus/nonaktifkan supplier',
        ...jsonContent(okResponseSchema(deleteSupplierResponseSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
    },
  });

  app.openapi(deleteSupplierRoute, async (c) => {
    const { id } = c.req.valid('param');
    const result = await deps.catalog.deleteSupplier(c.get('auth').id, id, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: result }, 200);
  });

  const listStockInsRoute = createRoute({
    method: 'get',
    path: '/stock-ins',
    tags: ['catalog'],
    summary: 'Riwayat stok masuk',
    middleware: [authMiddleware, stockInView] as const,
    security,
    request: {
      query: paginationQuery.extend({
        catalog_item_id: z.string().uuid().optional(),
        supplier_id: z.string().uuid().optional(),
        from: dateQuery.optional(),
        to: dateQuery.optional(),
        q: z.string().trim().max(100).optional(),
      }),
    },
    responses: {
      200: { description: 'Daftar nota stok masuk', ...jsonContent(paginatedResponseSchema(stockInReceiptSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(listStockInsRoute, async (c) => {
    const query = c.req.valid('query');
    const pagination = resolvePagination(query);
    const result = await deps.catalog.listStockIns(
      {
        catalogItemId: query.catalog_item_id,
        supplierId: query.supplier_id,
        from: query.from ? wibDayStart(query.from) : undefined,
        toExclusive: query.to ? wibNextDayStart(query.to) : undefined,
        q: query.q,
      },
      { limit: pagination.limit, offset: pagination.offset },
    );
    return c.json({ data: result.rows, meta: paginationMeta(pagination, result.total) }, 200);
  });

  const getStockInRoute = createRoute({
    method: 'get',
    path: '/stock-ins/{id}',
    tags: ['catalog'],
    summary: 'Detail nota stok masuk',
    middleware: [authMiddleware, stockInView] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Detail nota stok masuk',
        ...jsonContent(okResponseSchema(stockInReceiptDetailSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
    },
  });

  app.openapi(getStockInRoute, async (c) => {
    const { id } = c.req.valid('param');
    const result = await deps.catalog.getStockIn(id);
    return c.json({ data: result }, 200);
  });

  const createStockInRoute = createRoute({
    method: 'post',
    path: '/stock-ins',
    tags: ['catalog'],
    summary: 'Catat stok masuk multi-item (mendukung Idempotency-Key)',
    description:
      'Header opsional `Idempotency-Key` (maks. 64 karakter). Replay payload identik mengembalikan 200 dengan nota lama (stok tidak bertambah dua kali); payload berbeda mengembalikan 409 IDEMPOTENCY_CONFLICT.',
    middleware: [authMiddleware, stockInCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createStockInSchema) } },
    responses: {
      200: {
        description: 'Replay idempotent nota stok masuk yang sudah tersimpan',
        ...jsonContent(okResponseSchema(stockInReceiptDetailSchema)),
      },
      201: {
        description: 'Nota stok masuk tercatat',
        ...jsonContent(okResponseSchema(stockInReceiptDetailSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(createStockInRoute, async (c) => {
    const input = c.req.valid('json');
    const result = await deps.catalog.createStockIn(
      c.get('auth').id,
      input,
      c.req.header('idempotency-key'),
      { ipAddress: getClientIp(c, deps.config) },
    );
    return c.json({ data: result.receipt }, result.created ? 201 : 200);
  });

  return app;
}
