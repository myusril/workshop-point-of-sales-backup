import type { Database, DbExecutor } from '../../db/client';
import type { SettingsDto, UpdateSettingsInput } from './dto';
import { getOrCreateSettingsRow, insertAuditLog, lockSettingsRow, updateSettingsRow } from './repository';
import { normalizeIp } from '../../lib/request';
import type { settings as settingsTable } from './schema';

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
};

function toSettingsDto(row: {
  workshopName: string;
  workshopAddress: string | null;
  workshopPhone: string | null;
  receiptHeader: string | null;
  receiptFooter: string | null;
  taxRatePercent: number;
  currency: string;
}): SettingsDto {
  return {
    workshop_name: row.workshopName,
    workshop_address: row.workshopAddress,
    workshop_phone: row.workshopPhone,
    receipt_header: row.receiptHeader,
    receipt_footer: row.receiptFooter,
    tax_rate_percent: row.taxRatePercent,
    currency: row.currency,
  };
}

export class SystemService {
  constructor(private readonly db: Database) {}

  async getSettings(): Promise<SettingsDto> {
    const row = await getOrCreateSettingsRow(this.db);
    return toSettingsDto(row);
  }

  async updateSettings(
    actorId: string,
    input: UpdateSettingsInput,
    meta?: { ipAddress?: string | null },
  ): Promise<SettingsDto> {
    const patch: Partial<typeof settingsTable.$inferInsert> = {
      updatedBy: actorId,
    };
    if (input.workshop_name !== undefined) patch.workshopName = input.workshop_name;
    if (input.workshop_address !== undefined) patch.workshopAddress = input.workshop_address;
    if (input.workshop_phone !== undefined) patch.workshopPhone = input.workshop_phone;
    if (input.receipt_header !== undefined) patch.receiptHeader = input.receipt_header;
    if (input.receipt_footer !== undefined) patch.receiptFooter = input.receipt_footer;
    if (input.tax_rate_percent !== undefined) patch.taxRatePercent = input.tax_rate_percent;

    const updated = await updateSettingsRow(this.db, patch);
    const row = updated[0] ?? (await getOrCreateSettingsRow(this.db));
    await this.recordAudit({
      actorId,
      action: 'settings.update',
      entityType: 'settings',
      entityId: 'default',
      metadata: { changed_fields: Object.keys(input) },
      ipAddress: meta?.ipAddress ?? null,
    });
    return toSettingsDto(row);
  }

  async lockSettingsRow(executor: DbExecutor) {
    return lockSettingsRow(executor);
  }

  async recordAudit(entry: AuditEntry, executor?: DbExecutor): Promise<void> {
    await insertAuditLog(executor ?? this.db, {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      metadata: entry.metadata ?? {},
      ipAddress: normalizeIp(entry.ipAddress) ?? null,
    });
  }
}
