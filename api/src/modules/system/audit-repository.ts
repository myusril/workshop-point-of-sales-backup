import { and, count, desc, eq, gte, ilike, inArray, isNotNull, lt, or, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { roles, users } from '../auth/schema';
import { auditLogs } from './schema';

export type AuditLogFilters = {
  from?: Date;
  toExclusive?: Date;
  actorId?: string;
  entityTypes?: string[];
  action?: string;
  q?: string;
};

function buildConditions(filters: AuditLogFilters) {
  const conditions = [];
  if (filters.from) conditions.push(gte(auditLogs.createdAt, filters.from));
  if (filters.toExclusive) conditions.push(lt(auditLogs.createdAt, filters.toExclusive));
  if (filters.actorId) conditions.push(eq(auditLogs.actorId, filters.actorId));
  if (filters.entityTypes && filters.entityTypes.length > 0) {
    conditions.push(inArray(auditLogs.entityType, filters.entityTypes));
  }
  if (filters.action) conditions.push(eq(auditLogs.action, filters.action));
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(
        ilike(users.name, term),
        ilike(users.username, term),
        ilike(auditLogs.action, term),
        ilike(auditLogs.entityType, term),
        ilike(auditLogs.entityId, term),
        ilike(auditLogs.summary, term),
        sql`${auditLogs.metadata}::text ILIKE ${term}`,
      ),
    );
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

export async function listAuditLogRows(
  executor: DbExecutor,
  filters: AuditLogFilters,
  pagination: { limit: number; offset: number },
) {
  const where = buildConditions(filters);
  const rows = await executor
    .select({
      id: auditLogs.id,
      actorId: auditLogs.actorId,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      metadata: auditLogs.metadata,
      summary: auditLogs.summary,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
      actorName: users.name,
      actorUsername: users.username,
      actorLegacyRole: users.role,
      actorRoleCode: roles.code,
      actorRoleName: roles.name,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .leftJoin(roles, eq(users.roleId, roles.id))
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(pagination.limit)
    .offset(pagination.offset);

  const totalRows = await executor
    .select({ value: count() })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .where(where);
  return { rows, total: totalRows[0]?.value ?? 0 };
}

export async function listAuditActors(
  executor: DbExecutor,
  filters: { q?: string; limit: number },
) {
  const where = filters.q
    ? and(
        isNotNull(auditLogs.actorId),
        or(ilike(users.name, `%${filters.q}%`), ilike(users.username, `%${filters.q}%`)),
      )
    : isNotNull(auditLogs.actorId);
  const rows = await executor
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      roleCode: roles.code,
      roleName: roles.name,
      total: count(),
    })
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.actorId, users.id))
    .leftJoin(roles, eq(users.roleId, roles.id))
    .where(where)
    .groupBy(users.id, users.name, users.username, roles.code, roles.name)
    .orderBy(users.name, users.id)
    .limit(filters.limit);
  return rows;
}

export async function listDistinctAuditActions(executor: DbExecutor) {
  const rows = await executor
    .selectDistinct({ action: auditLogs.action })
    .from(auditLogs)
    .orderBy(auditLogs.action);
  return rows.map((row) => row.action);
}
