import { count, desc, eq, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { rolePermissions, roles, users } from './schema';
import type { PermissionEntry } from './permissions';

export type RoleRow = typeof roles.$inferSelect;
export type RolePermissionRow = typeof rolePermissions.$inferSelect;

export async function findRoleById(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(roles).where(eq(roles.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findRoleByIdForUpdate(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(roles).where(eq(roles.id, id)).limit(1).for('update');
  return rows[0] ?? null;
}

export async function findRoleByCodeForUpdate(executor: DbExecutor, code: string) {
  const normalized = code.trim().toLowerCase();
  const rows = await executor
    .select()
    .from(roles)
    .where(sql`lower(${roles.code}) = ${normalized}`)
    .limit(1)
    .for('update');
  return rows[0] ?? null;
}

export async function findRoleByCode(executor: DbExecutor, code: string) {
  const normalized = code.trim().toLowerCase();
  const rows = await executor
    .select()
    .from(roles)
    .where(sql`lower(${roles.code}) = ${normalized}`)
    .limit(1);
  return rows[0] ?? null;
}

export async function listRolesOrdered(executor: DbExecutor) {
  return executor.select().from(roles).orderBy(desc(roles.isBuiltin), roles.createdAt);
}

export async function listRoleUserCounts(executor: DbExecutor) {
  const rows = await executor
    .select({ roleId: users.roleId, value: count() })
    .from(users)
    .groupBy(users.roleId);
  return new Map(rows.map((row) => [row.roleId, row.value]));
}

export async function insertRole(
  executor: DbExecutor,
  values: typeof roles.$inferInsert,
): Promise<RoleRow> {
  const rows = await executor.insert(roles).values(values).returning();
  const created = rows[0];
  if (!created) throw new Error('Failed to insert role');
  return created;
}

export async function updateRoleRow(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof roles.$inferInsert>,
): Promise<RoleRow | null> {
  const rows = await executor
    .update(roles)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(roles.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function deleteRoleRow(executor: DbExecutor, id: string): Promise<boolean> {
  const rows = await executor.delete(roles).where(eq(roles.id, id)).returning({ id: roles.id });
  return rows.length > 0;
}

export async function listRolePermissionsByRoleId(executor: DbExecutor, roleId: string) {
  return executor.select().from(rolePermissions).where(eq(rolePermissions.roleId, roleId));
}

export async function insertDefaultRolePermissions(executor: DbExecutor, roleId: string) {
  const values = (
    ['dashboard', 'customers', 'catalog', 'suppliers', 'stock_in', 'transactions', 'reports', 'users', 'settings', 'access'] as const
  ).map((module) => ({ roleId, module }));
  if (values.length === 0) return;
  await executor.insert(rolePermissions).values(values).onConflictDoNothing();
}

export async function upsertRolePermission(
  executor: DbExecutor,
  roleId: string,
  entry: PermissionEntry,
) {
  await executor
    .insert(rolePermissions)
    .values({
      roleId,
      module: entry.module,
      canView: entry.view,
      canCreate: entry.create,
      canUpdate: entry.update,
      canDelete: entry.delete,
    })
    .onConflictDoUpdate({
      target: [rolePermissions.roleId, rolePermissions.module],
      set: {
        canView: entry.view,
        canCreate: entry.create,
        canUpdate: entry.update,
        canDelete: entry.delete,
        updatedAt: new Date(),
      },
    });
}

export async function countUsersByRoleId(executor: DbExecutor, roleId: string): Promise<number> {
  const rows = await executor
    .select({ value: count() })
    .from(users)
    .where(eq(users.roleId, roleId));
  return rows[0]?.value ?? 0;
}

export async function lockActiveUsersByRoleId(executor: DbExecutor, roleId: string): Promise<string[]> {
  const rows = await executor
    .select({ id: users.id })
    .from(users)
    .where(sql`${users.roleId} = ${roleId} AND ${users.isActive} = true`)
    .orderBy(users.id)
    .for('update');
  return rows.map((row) => row.id);
}

export async function countOtherActiveUsersByRoleId(
  executor: DbExecutor,
  roleId: string,
  excludeUserId: string,
): Promise<number> {
  const rows = await executor
    .select({ value: count() })
    .from(users)
    .where(sql`${users.roleId} = ${roleId} AND ${users.isActive} = true AND ${users.id} <> ${excludeUserId}`);
  return rows[0]?.value ?? 0;
}
