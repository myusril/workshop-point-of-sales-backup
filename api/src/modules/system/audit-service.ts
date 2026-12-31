import type { Database } from '../../db/client';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_MODULE_OPTIONS,
  buildAuditSummary,
  entityTypesForModuleFilter,
  sanitizeAuditMetadata,
} from './audit-sanitize';
import {
  listAuditActors,
  listAuditLogRows,
  listDistinctAuditActions,
  type AuditLogFilters,
} from './audit-repository';
import type {
  AuditActorOptionDto,
  AuditFilterOptionsDto,
  AuditLogItemDto,
} from './audit-dto';

const ENTITY_TYPE_TO_MODULE: Record<string, string> = {
  user: 'users',
  role: 'roles',
  settings: 'settings',
  customer: 'customers',
  vehicle: 'vehicles',
  service_category: 'catalog',
  catalog_item: 'catalog',
  supplier: 'suppliers',
  stock_in_receipt: 'stock_in',
  transaction: 'transactions',
};

const LEGACY_ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  kasir: 'Kasir',
};

export type AuditLogListFilters = {
  from?: Date;
  toExclusive?: Date;
  actorId?: string;
  module?: string;
  entityType?: string;
  action?: string;
  q?: string;
};

export class AuditService {
  constructor(private readonly db: Database) {}

  async listAuditLogs(
    filters: AuditLogListFilters,
    pagination: { limit: number; offset: number },
  ) {
    let entityTypes: string[] | undefined;
    if (filters.entityType) {
      entityTypes = [filters.entityType.trim().toLowerCase()];
    } else if (filters.module) {
      const moduleFilter = filters.module.trim().toLowerCase();
      entityTypes = entityTypesForModuleFilter(moduleFilter) ?? [moduleFilter];
    }
    const repositoryFilters: AuditLogFilters = {
      from: filters.from,
      toExclusive: filters.toExclusive,
      actorId: filters.actorId,
      entityTypes,
      action: filters.action,
      q: filters.q,
    };
    const { rows, total } = await listAuditLogRows(this.db, repositoryFilters, pagination);
    const items: AuditLogItemDto[] = rows.map((row) => {
      const metadata = sanitizeAuditMetadata(row.metadata);
      const actorRoleCode = row.actorRoleCode ?? row.actorLegacyRole ?? null;
      const actorRole =
        row.actorRoleName ??
        (row.actorLegacyRole ? LEGACY_ROLE_LABELS[row.actorLegacyRole] ?? row.actorLegacyRole : null);
      return {
        id: row.id,
        action: row.action,
        entity_type: row.entityType,
        entity_id: row.entityId,
        module: ENTITY_TYPE_TO_MODULE[row.entityType] ?? row.entityType,
        summary: row.summary ?? buildAuditSummary(row.action, metadata),
        actor_id: row.actorId,
        actor_name: row.actorName ?? null,
        actor_username: row.actorUsername ?? null,
        actor_role: actorRole,
        actor_role_code: actorRoleCode,
        metadata,
        ip_address: row.ipAddress,
        created_at: row.createdAt.toISOString(),
      };
    });
    return { rows: items, total };
  }

  async listActors(filters: { q?: string; limit: number }): Promise<AuditActorOptionDto[]> {
    const rows = await listAuditActors(this.db, filters);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      role_code: row.roleCode ?? null,
      role_name: row.roleName ?? null,
      total: Number(row.total),
    }));
  }

  async getFilterOptions(): Promise<AuditFilterOptionsDto> {
    const [actors, distinctActions] = await Promise.all([
      this.listActors({ limit: 100 }),
      listDistinctAuditActions(this.db),
    ]);
    const knownActions = new Map(AUDIT_ACTION_OPTIONS.map((item) => [item.value, item.label]));
    const actions = Array.from(new Set([...knownActions.keys(), ...distinctActions]))
      .sort()
      .map((value) => ({ value, label: knownActions.get(value) ?? value }));
    return {
      actors,
      modules: AUDIT_MODULE_OPTIONS,
      actions,
    };
  }
}
