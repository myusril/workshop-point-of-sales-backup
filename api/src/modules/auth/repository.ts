import { and, count, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { refreshTokens, users } from './schema';

export type UserRow = typeof users.$inferSelect;

export async function findUserByUsername(executor: DbExecutor, username: string) {
  const rows = await executor
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  return rows[0] ?? null;
}

export async function findUsersByIds(executor: DbExecutor, ids: string[]) {
  if (ids.length === 0) return [];
  return executor.select().from(users).where(inArray(users.id, ids));
}

export async function findUserById(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findUserByIdForUpdate(executor: DbExecutor, id: string) {
  const rows = await executor.select().from(users).where(eq(users.id, id)).limit(1).for('update');
  return rows[0] ?? null;
}

export async function touchLastLogin(executor: DbExecutor, id: string, at: Date) {
  await executor.update(users).set({ lastLoginAt: at, updatedAt: at }).where(eq(users.id, id));
}

export type ListUsersFilters = {
  roleId?: string;
  isActive?: boolean;
  q?: string;
};

export async function listUsers(
  executor: DbExecutor,
  filters: ListUsersFilters,
  pagination: { limit: number; offset: number },
) {
  const conditions = [];
  if (filters.roleId) conditions.push(eq(users.roleId, filters.roleId));
  if (filters.isActive !== undefined) conditions.push(eq(users.isActive, filters.isActive));
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(or(ilike(users.name, term), ilike(users.username, term)));
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await executor
    .select()
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(pagination.limit)
    .offset(pagination.offset);
  const totalRows = await executor.select({ value: count() }).from(users).where(where);
  return { rows, total: totalRows[0]?.value ?? 0 };
}

export async function insertUser(
  executor: DbExecutor,
  values: typeof users.$inferInsert,
): Promise<UserRow> {
  const rows = await executor.insert(users).values(values).returning();
  const created = rows[0];
  if (!created) throw new Error('Failed to insert user');
  return created;
}

export async function updateUserRow(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof users.$inferInsert>,
): Promise<UserRow | null> {
  const rows = await executor
    .update(users)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  return rows[0] ?? null;
}

export async function insertRefreshToken(
  executor: DbExecutor,
  values: typeof refreshTokens.$inferInsert,
) {
  await executor.insert(refreshTokens).values(values);
}

export async function findRefreshTokenByHash(executor: DbExecutor, tokenHash: string) {
  const rows = await executor
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);
  return rows[0] ?? null;
}

export async function findRefreshTokenByIdForUpdate(executor: DbExecutor, id: string) {
  const rows = await executor
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.id, id))
    .limit(1)
    .for('update');
  return rows[0] ?? null;
}

export async function revokeRefreshTokenById(
  executor: DbExecutor,
  id: string,
  at: Date,
): Promise<boolean> {
  const rows = await executor
    .update(refreshTokens)
    .set({ revokedAt: at })
    .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)))
    .returning({ id: refreshTokens.id });
  return rows.length > 0;
}

export async function revokeRefreshTokenByHash(executor: DbExecutor, tokenHash: string, at: Date) {
  await executor
    .update(refreshTokens)
    .set({ revokedAt: at })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
}

export async function revokeRefreshTokensByUserId(
  executor: DbExecutor,
  userId: string,
  at: Date,
): Promise<number> {
  const rows = await executor
    .update(refreshTokens)
    .set({ revokedAt: at })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)))
    .returning({ id: refreshTokens.id });
  return rows.length;
}
