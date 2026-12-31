import { z } from '@hono/zod-openapi';
import { paginationQuery } from '../../lib/http';

export const auditLogListQuerySchema = paginationQuery.extend({
  from: z.string().optional(),
  to: z.string().optional(),
  actor_id: z.string().uuid().optional(),
  module: z.string().trim().max(60).optional(),
  entity_type: z.string().trim().max(60).optional(),
  action: z.string().trim().max(60).optional(),
  q: z.string().trim().max(100).optional(),
});

export const auditLogItemSchema = z.object({
  id: z.string(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: z.string(),
  module: z.string(),
  summary: z.string(),
  actor_id: z.string().nullable(),
  actor_name: z.string().nullable(),
  actor_username: z.string().nullable(),
  actor_role: z.string().nullable(),
  actor_role_code: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  ip_address: z.string().nullable(),
  created_at: z.string(),
});

export const auditActorOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  role_code: z.string().nullable(),
  role_name: z.string().nullable(),
  total: z.number().int(),
});

export const auditActorQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const auditFilterOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export const auditFilterOptionsSchema = z.object({
  actors: z.array(auditActorOptionSchema),
  modules: z.array(auditFilterOptionSchema),
  actions: z.array(auditFilterOptionSchema),
});

export type AuditLogListQuery = z.infer<typeof auditLogListQuerySchema>;
export type AuditLogItemDto = z.infer<typeof auditLogItemSchema>;
export type AuditActorOptionDto = z.infer<typeof auditActorOptionSchema>;
export type AuditFilterOptionsDto = z.infer<typeof auditFilterOptionsSchema>;
