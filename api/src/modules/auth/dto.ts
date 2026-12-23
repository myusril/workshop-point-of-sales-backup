import { z } from '@hono/zod-openapi';

export const roleSchema = z.enum(['owner', 'kasir']);

export const loginRequestSchema = z
  .object({
    username: z.string().trim().min(1).max(50),
    password: z.string().min(1).max(200),
    device_info: z.string().trim().max(180).optional(),
    client: z.enum(['web', 'mobile']).optional(),
  })
  .strict();

export const refreshRequestSchema = z
  .object({
    refresh_token: z.string().min(1).max(200).optional(),
  })
  .strict();

export const logoutRequestSchema = z
  .object({
    refresh_token: z.string().min(1).max(200).optional(),
  })
  .strict();

export const authUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  role: roleSchema,
});

export const loginResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().int(),
  user: authUserSchema,
});

export const refreshResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().int(),
});

export const meResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  role: roleSchema,
  is_active: z.boolean(),
});

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  role: roleSchema,
  is_active: z.boolean(),
  last_login_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    username: z
      .string()
      .trim()
      .min(3)
      .max(50)
      .regex(/^[a-zA-Z0-9._-]+$/, 'username hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung'),
    password: z.string().min(8, 'password minimal 8 karakter').max(200),
    role: roleSchema,
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    role: roleSchema.optional(),
    is_active: z.boolean().optional(),
    password: z.string().min(8, 'password minimal 8 karakter').max(200).optional(),
  })
  .strict();

export type LoginInput = z.infer<typeof loginRequestSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UserDto = z.infer<typeof userSchema>;
