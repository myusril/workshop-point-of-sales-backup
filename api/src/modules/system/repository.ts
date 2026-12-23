import { eq } from 'drizzle-orm';
import type { DbExecutor } from '../../db/client';
import { auditLogs, settings } from './schema';

export async function getOrCreateSettingsRow(executor: DbExecutor) {
  const existing = await executor.select().from(settings).where(eq(settings.id, 'default')).limit(1);
  if (existing[0]) return existing[0];
  const inserted = await executor
    .insert(settings)
    .values({ id: 'default' })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) return inserted[0];
  const fallback = await executor.select().from(settings).where(eq(settings.id, 'default')).limit(1);
  if (!fallback[0]) throw new Error('Settings singleton could not be initialised');
  return fallback[0];
}

export async function lockSettingsRow(executor: DbExecutor) {
  await getOrCreateSettingsRow(executor);
  const rows = await executor
    .select()
    .from(settings)
    .where(eq(settings.id, 'default'))
    .limit(1)
    .for('update');
  const row = rows[0];
  if (!row) throw new Error('Settings singleton could not be locked');
  return row;
}

export async function updateSettingsRow(
  executor: DbExecutor,
  values: Partial<typeof settings.$inferInsert>,
) {
  return executor
    .update(settings)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(settings.id, 'default'))
    .returning();
}

export async function insertAuditLog(executor: DbExecutor, values: typeof auditLogs.$inferInsert) {
  await executor.insert(auditLogs).values(values);
}
