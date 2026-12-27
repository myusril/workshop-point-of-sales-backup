import { z } from '@hono/zod-openapi';

export const roleSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  is_builtin: z.boolean(),
  users_count: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const createRoleSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama peran wajib diisi.').max(120),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama peran wajib diisi.').max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const permissionActionsSchema = z.object({
  view: z.boolean().default(false),
  create: z.boolean().default(false),
  update: z.boolean().default(false),
  delete: z.boolean().default(false),
});

export const permissionEntrySchema = z
  .object({
    module: z.string().trim().min(1).max(40),
    view: z.boolean().default(false),
    create: z.boolean().default(false),
    update: z.boolean().default(false),
    delete: z.boolean().default(false),
  })
  .strict();

export const updateRolePermissionsSchema = z
  .object({
    permissions: z.array(permissionEntrySchema).min(1),
  })
  .strict();

export const roleModulePermissionSchema = z.object({
  module: z.string(),
  label: z.string(),
  permissions: permissionActionsSchema,
  locked: z.boolean(),
});

export const rolePermissionsResponseSchema = z.object({
  role: roleSchema,
  modules: z.array(roleModulePermissionSchema),
});

export const deleteRoleResponseSchema = z.object({
  id: z.string(),
  action: z.literal('deleted'),
});

export type RoleDto = z.infer<typeof roleSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
export type RoleModulePermissionDto = z.infer<typeof roleModulePermissionSchema>;
export type RolePermissionsResponse = z.infer<typeof rolePermissionsResponseSchema>;
