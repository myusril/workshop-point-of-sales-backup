import type { AppConfig } from '../../env';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { errorResponses, jsonContent, okResponseSchema, security } from '../../lib/openapi';
import { getClientIp } from '../../lib/request';
import { createAuthMiddleware, requireAnyPermission, requirePermission } from '../../middleware/auth';
import type { AppEnv } from '../../types';
import type { TokenService } from '../../lib/tokens';
import type { AuthService } from './service';
import type { RoleService } from './role-service';
import {
  createRoleSchema,
  deleteRoleResponseSchema,
  rolePermissionsResponseSchema,
  roleSchema,
  updateRolePermissionsSchema,
  updateRoleSchema,
} from './role-dto';

type Deps = {
  config: AppConfig;
  auth: AuthService;
  tokenService: TokenService;
  roles: RoleService;
};

export function createRoleRoutes(deps: Deps) {
  const app = new OpenAPIHono<AppEnv>();
  const authMiddleware = createAuthMiddleware(deps);
  const accessView = requirePermission('access', 'view');
  const accessCreate = requirePermission('access', 'create');
  const accessUpdate = requirePermission('access', 'update');
  const accessDelete = requirePermission('access', 'delete');
  const roleCatalogReader = requireAnyPermission([
    ['access', 'view'],
    ['users', 'view'],
  ]);

  const listRolesRoute = createRoute({
    method: 'get',
    path: '/roles',
    tags: ['roles'],
    summary: 'Daftar peran bawaan dan custom',
    middleware: [authMiddleware, roleCatalogReader] as const,
    security,
    responses: {
      200: {
        description: 'Daftar peran',
        ...jsonContent(okResponseSchema(z.array(roleSchema))),
      },
      401: errorResponses[401],
      403: errorResponses[403],
    },
  });

  app.openapi(listRolesRoute, async (c) => {
    return c.json({ data: await deps.roles.listRoles() }, 200);
  });

  const createRoleRoute = createRoute({
    method: 'post',
    path: '/roles',
    tags: ['roles'],
    summary: 'Buat peran custom baru',
    middleware: [authMiddleware, accessCreate] as const,
    security,
    request: { body: { required: true, ...jsonContent(createRoleSchema) } },
    responses: {
      201: { description: 'Peran baru', ...jsonContent(okResponseSchema(roleSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      409: errorResponses[409],
    },
  });

  app.openapi(createRoleRoute, async (c) => {
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const created = await deps.roles.createRole(actor, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: created }, 201);
  });

  const updateRoleRoute = createRoute({
    method: 'patch',
    path: '/roles/{id}',
    tags: ['roles'],
    summary: 'Ubah nama atau deskripsi peran',
    middleware: [authMiddleware, accessUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateRoleSchema) },
    },
    responses: {
      200: { description: 'Peran terbaru', ...jsonContent(okResponseSchema(roleSchema)) },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(updateRoleRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const updated = await deps.roles.updateRole(actor, id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: updated }, 200);
  });

  const deleteRoleRoute = createRoute({
    method: 'delete',
    path: '/roles/{id}',
    tags: ['roles'],
    summary: 'Hapus peran custom yang tidak dipakai akun',
    middleware: [authMiddleware, accessDelete] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Peran dihapus',
        ...jsonContent(okResponseSchema(deleteRoleResponseSchema)),
      },
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
      409: errorResponses[409],
    },
  });

  app.openapi(deleteRoleRoute, async (c) => {
    const { id } = c.req.valid('param');
    const actor = c.get('auth');
    const deleted = await deps.roles.deleteRole(actor, id, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: deleted }, 200);
  });

  const getRolePermissionsRoute = createRoute({
    method: 'get',
    path: '/roles/{id}/permissions',
    tags: ['roles'],
    summary: 'Matriks hak akses sebuah peran',
    middleware: [authMiddleware, accessView] as const,
    security,
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: {
        description: 'Matriks hak akses peran',
        ...jsonContent(okResponseSchema(rolePermissionsResponseSchema)),
      },
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
    },
  });

  app.openapi(getRolePermissionsRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json({ data: await deps.roles.getRolePermissions(id) }, 200);
  });

  const updateRolePermissionsRoute = createRoute({
    method: 'put',
    path: '/roles/{id}/permissions',
    tags: ['roles'],
    summary: 'Simpan matriks hak akses peran secara atomik',
    middleware: [authMiddleware, accessUpdate] as const,
    security,
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: { required: true, ...jsonContent(updateRolePermissionsSchema) },
    },
    responses: {
      200: {
        description: 'Matriks hak akses terbaru',
        ...jsonContent(okResponseSchema(rolePermissionsResponseSchema)),
      },
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404],
    },
  });

  app.openapi(updateRolePermissionsRoute, async (c) => {
    const { id } = c.req.valid('param');
    const input = c.req.valid('json');
    const actor = c.get('auth');
    const updated = await deps.roles.updateRolePermissions(actor, id, input, {
      ipAddress: getClientIp(c, deps.config),
    });
    return c.json({ data: updated }, 200);
  });

  return app;
}
