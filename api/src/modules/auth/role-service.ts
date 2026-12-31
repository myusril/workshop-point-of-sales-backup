import type { Database, DbExecutor } from '../../db/client';
import { appError } from '../../lib/errors';
import { isPgForeignKeyViolation, isPgUniqueViolation } from '../../lib/http';
import type { AuthUser } from '../../types';
import type { SystemService } from '../system/service';
import {
  MODULE_LABELS,
  PERMISSION_ACTIONS,
  PERMISSION_MODULE_KEYS,
  hasPermission,
  isPermissionModule,
  permissionMatrixAllowsOnlyAdminAccess,
  permissionMatrixForRoleCode,
  permissionMatrixFromRows,
  type PermissionEntry,
} from './permissions';
import {
  countUsersByRoleId,
  deleteRoleRow,
  findRoleByCode,
  findRoleById,
  findRoleByIdForUpdate,
  insertDefaultRolePermissions,
  insertRole,
  listRolePermissionsByRoleId,
  listRoleUserCounts,
  listRolesOrdered,
  updateRoleRow,
  upsertRolePermission,
  type RoleRow,
} from './role-repository';
import type { roles as rolesTable } from './schema';
import type {
  CreateRoleInput,
  RoleDto,
  RoleModulePermissionDto,
  RolePermissionsResponse,
  UpdateRoleInput,
  UpdateRolePermissionsInput,
} from './role-dto';

type Meta = { ipAddress?: string | null };

function toRoleDto(row: RoleRow, usersCount: number): RoleDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    is_builtin: row.isBuiltin,
    users_count: usersCount,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function slugifyRoleName(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  if (!base) return 'role_custom';
  return /^[a-z]/.test(base) ? base : `role_${base}`;
}

export class RoleService {
  constructor(
    private readonly db: Database,
    private readonly systemService: SystemService,
  ) {}

  private async ensureActorPermission(actor: AuthUser, module: 'access', action: 'view' | 'create' | 'update' | 'delete') {
    if (!hasPermission(actor.permissions, module, action)) {
      throw appError.forbidden('Anda tidak memiliki izin untuk mengakses fitur ini.');
    }
  }

  private async generateUniqueRoleCode(executor: DbExecutor, name: string): Promise<string> {
    const base = slugifyRoleName(name);
    let candidate = base;
    let suffix = 2;
    while (await findRoleByCode(executor, candidate)) {
      const suffixText = `_${suffix}`;
      candidate = `${base.slice(0, 60 - suffixText.length)}${suffixText}`;
      suffix += 1;
    }
    return candidate;
  }

  async listRoles(): Promise<RoleDto[]> {
    const [rows, counts] = await Promise.all([
      listRolesOrdered(this.db),
      listRoleUserCounts(this.db),
    ]);
    return rows.map((row) => toRoleDto(row, counts.get(row.id) ?? 0));
  }

  async getRolePermissions(roleId: string): Promise<RolePermissionsResponse> {
    const role = await findRoleById(this.db, roleId);
    if (!role) throw appError.notFound('Peran tidak ditemukan.');
    const [rows, usersCount] = await Promise.all([
      listRolePermissionsByRoleId(this.db, roleId),
      countUsersByRoleId(this.db, roleId),
    ]);
    const matrix = permissionMatrixForRoleCode(role.code, rows);
    const modules: RoleModulePermissionDto[] = PERMISSION_MODULE_KEYS.map((module) => ({
      module,
      label: MODULE_LABELS[module],
      permissions: {
        view: matrix[module].view,
        create: matrix[module].create,
        update: matrix[module].update,
        delete: matrix[module].delete,
      },
      locked:
        role.code === 'owner' ||
        (module === 'access' && role.code !== 'admin' && role.code !== 'owner'),
    }));
    return { role: toRoleDto(role, usersCount), modules };
  }

  async createRole(actor: AuthUser, input: CreateRoleInput, meta?: Meta): Promise<RoleDto> {
    await this.ensureActorPermission(actor, 'access', 'create');
    const name = input.name.trim();
    const description = input.description?.trim() ?? null;
    let created: RoleRow;
    try {
      created = await this.db.transaction(async (tx) => {
        const code = await this.generateUniqueRoleCode(tx, name);
        const inserted = await insertRole(tx, {
          code,
          name,
          description: description && description.length > 0 ? description : null,
          isBuiltin: false,
        });
        await insertDefaultRolePermissions(tx, inserted.id);
        await this.systemService.recordAudit(
          {
            actorId: actor.id,
            action: 'role.create',
            entityType: 'role',
            entityId: inserted.id,
            metadata: { code: inserted.code, name: inserted.name },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        return inserted;
      });
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateRole();
      throw error;
    }
    return toRoleDto(created, 0);
  }

  async updateRole(
    actor: AuthUser,
    roleId: string,
    input: UpdateRoleInput,
    meta?: Meta,
  ): Promise<RoleDto> {
    await this.ensureActorPermission(actor, 'access', 'update');
    const target = await findRoleById(this.db, roleId);
    if (!target) throw appError.notFound('Peran tidak ditemukan.');
    if (target.code === 'owner' && actor.roleCode !== 'owner') {
      throw appError.forbidden('Anda tidak dapat mengubah peran Owner.');
    }
    const patch: Partial<typeof rolesTable.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.description !== undefined) {
      const description = input.description?.trim() ?? null;
      patch.description = description && description.length > 0 ? description : null;
    }
    let updated: RoleRow | null;
    try {
      updated = await updateRoleRow(this.db, roleId, patch);
    } catch (error) {
      if (isPgUniqueViolation(error)) throw appError.duplicateRole();
      throw error;
    }
    if (!updated) throw appError.notFound('Peran tidak ditemukan.');
    const usersCount = await countUsersByRoleId(this.db, roleId);
    await this.systemService.recordAudit({
      actorId: actor.id,
      action: 'role.update',
      entityType: 'role',
      entityId: updated.id,
      metadata: {
        code: updated.code,
        name: updated.name,
        changed_fields: Object.keys(input),
        before: { name: target.name, description: target.description },
        after: { name: updated.name, description: updated.description },
      },
      ipAddress: meta?.ipAddress ?? null,
    });
    return toRoleDto(updated, usersCount);
  }

  async deleteRole(
    actor: AuthUser,
    roleId: string,
    meta?: Meta,
  ): Promise<{ id: string; action: 'deleted' }> {
    await this.ensureActorPermission(actor, 'access', 'delete');
    const target = await findRoleById(this.db, roleId);
    if (!target) throw appError.notFound('Peran tidak ditemukan.');
    if (target.isBuiltin) throw appError.forbidden('Peran bawaan tidak dapat dihapus.');
    if (target.code === 'owner' && actor.roleCode !== 'owner') {
      throw appError.forbidden('Anda tidak dapat menghapus peran Owner.');
    }
    let deleted = false;
    try {
      deleted = await this.db.transaction(async (tx) => {
        const lockedTarget = await findRoleByIdForUpdate(tx, roleId);
        if (!lockedTarget) return false;
        if (lockedTarget.isBuiltin) throw appError.forbidden('Peran bawaan tidak dapat dihapus.');
        if (lockedTarget.code === 'owner' && actor.roleCode !== 'owner') {
          throw appError.forbidden('Anda tidak dapat menghapus peran Owner.');
        }
        const usersCount = await countUsersByRoleId(tx, roleId);
        if (usersCount > 0) throw appError.roleInUse();
        const removed = await deleteRoleRow(tx, roleId);
        if (!removed) return false;
        await this.systemService.recordAudit(
          {
            actorId: actor.id,
            action: 'role.delete',
            entityType: 'role',
            entityId: lockedTarget.id,
            metadata: { code: lockedTarget.code, name: lockedTarget.name },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        return true;
      });
    } catch (error) {
      if (isPgForeignKeyViolation(error)) throw appError.roleInUse();
      throw error;
    }
    if (!deleted) throw appError.notFound('Peran tidak ditemukan.');
    return { id: roleId, action: 'deleted' };
  }

  async updateRolePermissions(
    actor: AuthUser,
    roleId: string,
    input: UpdateRolePermissionsInput,
    meta?: Meta,
  ): Promise<RolePermissionsResponse> {
    await this.ensureActorPermission(actor, 'access', 'update');
    const target = await findRoleById(this.db, roleId);
    if (!target) throw appError.notFound('Peran tidak ditemukan.');
    if (target.code === 'owner') {
      throw appError.forbidden('Hak akses peran Owner tidak dapat diubah.');
    }
    if (actor.roleCode !== 'owner' && target.id === actor.roleId) {
      throw appError.forbidden('Anda tidak dapat mengubah hak akses peran Anda sendiri.');
    }

    const seen = new Set<string>();
    const entries: PermissionEntry[] = [];
    for (const [index, item] of input.permissions.entries()) {
      if (!isPermissionModule(item.module)) {
        throw appError.validation('Modul hak akses tidak dikenal.', [
          { field: `permissions[${index}].module`, message: 'Modul hak akses tidak dikenal.' },
        ]);
      }
      if (seen.has(item.module)) {
        throw appError.validation('Modul hak akses tidak boleh duplikat.', [
          { field: `permissions[${index}].module`, message: 'Modul hak akses duplikat.' },
        ]);
      }
      seen.add(item.module);
      entries.push({
        module: item.module,
        view: item.view,
        create: item.create,
        update: item.update,
        delete: item.delete,
      });
    }

    const existingRows = await listRolePermissionsByRoleId(this.db, roleId);
    const merged = permissionMatrixFromRows(existingRows);
    for (const entry of entries) {
      merged[entry.module] = {
        view: entry.view,
        create: entry.create,
        update: entry.update,
        delete: entry.delete,
      };
    }
    const reportsProvided = entries.some((entry) => entry.module === 'reports');
    const dashboardProvided = entries.some((entry) => entry.module === 'dashboard');
    if (reportsProvided) {
      merged.dashboard = { ...merged.reports };
    } else if (dashboardProvided) {
      merged.reports = { ...merged.dashboard };
    }
    const permissionModulesTouched = reportsProvided || dashboardProvided;
    const normalizedEntries: PermissionEntry[] = entries
      .filter((entry) => entry.module !== 'reports' && entry.module !== 'dashboard')
      .map((entry) => ({ ...entry }));
    if (permissionModulesTouched) {
      normalizedEntries.push(
        { module: 'dashboard', ...merged.dashboard },
        { module: 'reports', ...merged.reports },
      );
    }

    if (!permissionMatrixAllowsOnlyAdminAccess(target.code, merged)) {
      throw appError.validation('Modul Hak Akses hanya dapat diberikan kepada peran Admin.', [
        {
          field: 'permissions.access',
          message: 'Modul Hak Akses hanya dapat diberikan kepada peran Admin.',
        },
      ]);
    }

    if (actor.roleCode !== 'owner') {
      for (const entry of normalizedEntries) {
        for (const action of PERMISSION_ACTIONS) {
          if (entry[action] && !hasPermission(actor.permissions, entry.module, action)) {
            throw appError.forbidden('Anda tidak dapat memberikan izin yang tidak Anda miliki.', [
              {
                field: `permissions.${entry.module}.${action}`,
                message: 'Izin melebihi hak akses Anda.',
              },
            ]);
          }
        }
      }
    }

    const seenNormalized = new Set<string>();
    const entriesToSave = normalizedEntries.filter((entry) => {
      if (seenNormalized.has(entry.module)) return false;
      seenNormalized.add(entry.module);
      return true;
    });
    await this.db.transaction(async (tx) => {
      for (const entry of entriesToSave) {
        await upsertRolePermission(tx, roleId, entry);
      }
      await this.systemService.recordAudit(
        {
          actorId: actor.id,
          action: 'role.permissions.update',
          entityType: 'role',
          entityId: target.id,
          metadata: {
            role_code: target.code,
            role_name: target.name,
            modules: entries.map((entry) => ({
              module: entry.module,
              view: entry.view,
              create: entry.create,
              update: entry.update,
              delete: entry.delete,
            })),
            before: {
              modules: existingRows.map((row) => ({
                module: row.module,
                view: row.canView,
                create: row.canCreate,
                update: row.canUpdate,
                delete: row.canDelete,
              })),
            },
            after: {
              modules: entriesToSave.map((entry) => ({
                module: entry.module,
                view: entry.view,
                create: entry.create,
                update: entry.update,
                delete: entry.delete,
              })),
            },
          },
          ipAddress: meta?.ipAddress ?? null,
        },
        tx,
      );
    });

    return this.getRolePermissions(roleId);
  }

}
