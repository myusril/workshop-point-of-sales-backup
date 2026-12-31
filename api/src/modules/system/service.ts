import type { Database, DbExecutor } from '../../db/client';
import type { SettingsDto, UpdateSettingsInput } from './dto';
import { getOrCreateSettingsRow, insertAuditLog, lockSettingsRow, updateSettingsRow } from './repository';
import { normalizeIp } from '../../lib/request';
import { buildAuditSummary, sanitizeAuditMetadata } from './audit-sanitize';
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
  receiptPaperSize: string;
  taxRatePercent: number;
  cashRoundingEnabled: boolean;
  cashRoundingUnit: number;
  cashRoundingMode: string;
  currency: string;
}): SettingsDto {
  return {
    workshop_name: row.workshopName,
    workshop_address: row.workshopAddress,
    workshop_phone: row.workshopPhone,
    receipt_header: row.receiptHeader,
    receipt_footer: row.receiptFooter,
    receipt_paper_size: row.receiptPaperSize as '58mm' | '80mm',
    tax_rate_percent: row.taxRatePercent,
    cash_rounding_enabled: row.cashRoundingEnabled,
    cash_rounding_unit: row.cashRoundingUnit as 100 | 500 | 1000,
    cash_rounding_mode: row.cashRoundingMode as 'nearest' | 'down' | 'up',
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
    if (input.receipt_paper_size !== undefined) patch.receiptPaperSize = input.receipt_paper_size;
    if (input.tax_rate_percent !== undefined) patch.taxRatePercent = input.tax_rate_percent;
    if (input.cash_rounding_enabled !== undefined) {
      patch.cashRoundingEnabled = input.cash_rounding_enabled;
    }
    if (input.cash_rounding_unit !== undefined) patch.cashRoundingUnit = input.cash_rounding_unit;
    if (input.cash_rounding_mode !== undefined) patch.cashRoundingMode = input.cash_rounding_mode;

    const before = toSettingsDto(await getOrCreateSettingsRow(this.db));
    const updated = await updateSettingsRow(this.db, patch);
    const row = updated[0] ?? (await getOrCreateSettingsRow(this.db));
    const after = toSettingsDto(row);
    const changedFields = Object.keys(input);
    const beforeSubset: Record<string, unknown> = {};
    const afterSubset: Record<string, unknown> = {};
    for (const field of changedFields) {
      const key = field as keyof SettingsDto;
      beforeSubset[key] = before[key];
      afterSubset[key] = after[key];
    }
    await this.recordAudit({
      actorId,
      action: 'settings.update',
      entityType: 'settings',
      entityId: 'default',
      metadata: {
        changed_fields: changedFields,
        before: beforeSubset,
        after: afterSubset,
      },
      ipAddress: meta?.ipAddress ?? null,
    });
    return after;
  }

  async lockSettingsRow(executor: DbExecutor) {
    return lockSettingsRow(executor);
  }

  async recordAudit(entry: AuditEntry, executor?: DbExecutor): Promise<void> {
    const metadata = sanitizeAuditMetadata(entry.metadata ?? {});
    await insertAuditLog(executor ?? this.db, {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      metadata,
      summary: buildAuditSummary(entry.action, metadata),
      ipAddress: normalizeIp(entry.ipAddress) ?? null,
    });
  }
}
