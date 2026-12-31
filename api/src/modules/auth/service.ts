import type { Database, DbExecutor } from '../../db/client';
import { appError } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';
import { isPgForeignKeyViolation, isPgUniqueViolation } from '../../lib/http';
import type { RateLimiter } from '../../lib/rate-limit';
import type { TokenService } from '../../lib/tokens';
import type { AuthUser } from '../../types';
import type { SystemService } from '../system/service';
import type { users as usersTable } from './schema';
import type { AuthUserDto, ChangePasswordInput, CreateUserInput, LoginInput, MeResponse, UpdateUserInput, UserDto } from './dto';
import {
  permissionEntriesFromMatrix,
  permissionMatrixForRoleCode,
  isPermissionSubset,
  type PermissionMatrix,
} from './permissions';
import {
  countOtherActiveUsersByRoleId,
  findRoleByCode,
  findRoleByCodeForUpdate,
  findRoleById,
  listRolePermissionsByRoleId,
  lockActiveUsersByRoleId,
  listRolesOrdered,
  type RoleRow,
} from './role-repository';
import {
  findRefreshTokenByHash,
  findRefreshTokenByIdForUpdate,
  findUserById,
  findUserByIdForUpdate,
  findUsersByIds,
  findUserByUsername,
  insertRefreshToken,
  insertUser,
  listUsers,
  revokeRefreshTokenById,
  revokeRefreshTokenByHash,
  revokeRefreshTokensByUserId,
  touchLastLogin,
  updateUserRow,
  type UserRow,
} from './repository';

const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7nl0Y5Q1Kb9k1oN5jJqQ0J5R5YQw1qK';

export type SessionPayload = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};

export type LoginResult = SessionPayload & {
  user: AuthUserDto;
};

type LegacyRole = 'owner' | 'kasir';

function normalizeRoleCodeInput(value: string): string {
  const normalized = value.trim().toLowerCase();
  return normalized === 'kasir' ? 'cashier' : normalized;
}

function legacyRoleForCode(code: string): LegacyRole {
  return code === 'owner' ? 'owner' : 'kasir';
}

function toUserDto(row: UserRow, role: RoleRow): UserDto {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: legacyRoleForCode(role.code),
    role_id: role.id,
    role_code: role.code,
    role_name: role.name,
    is_active: row.isActive,
    last_login_at: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function toAuthUser(row: UserRow, role: RoleRow, permissions: PermissionMatrix): AuthUser {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: legacyRoleForCode(role.code),
    roleId: role.id,
    roleCode: role.code,
    roleName: role.name,
    permissions,
    isActive: row.isActive,
  };
}

function toAuthUserDto(user: AuthUser): AuthUserDto {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    role_id: user.roleId,
    role_code: user.roleCode,
    role_name: user.roleName,
    permissions: permissionEntriesFromMatrix(user.permissions),
  };
}

function toMeResponse(user: AuthUser): MeResponse {
  return {
    ...toAuthUserDto(user),
    is_active: user.isActive,
  };
}

export class AuthService {
  constructor(
    private readonly db: Database,
    private readonly tokenService: TokenService,
    private readonly rateLimiter: RateLimiter,
    private readonly systemService: SystemService,
  ) {}

  private async resolveRoleForUser(executor: DbExecutor, user: UserRow): Promise<RoleRow> {
    if (user.roleId) {
      const byId = await findRoleById(executor, user.roleId);
      if (byId) return byId;
    }
    const fallback = await findRoleByCode(executor, user.role === 'owner' ? 'owner' : 'cashier');
    if (!fallback) {
      throw new Error('Peran bawaan tidak ditemukan. Jalankan migrasi database terlebih dahulu.');
    }
    return fallback;
  }

  private async permissionsForRole(executor: DbExecutor, role: RoleRow): Promise<PermissionMatrix> {
    const rows = await listRolePermissionsByRoleId(executor, role.id);
    return permissionMatrixForRoleCode(role.code, rows);
  }

  private async buildAuthUser(executor: DbExecutor, user: UserRow): Promise<AuthUser> {
    const role = await this.resolveRoleForUser(executor, user);
    const permissions = await this.permissionsForRole(executor, role);
    return toAuthUser(user, role, permissions);
  }

  private async resolveRoleFromInput(
    executor: DbExecutor,
    input: { role?: string; role_id?: string },
    required: boolean,
  ): Promise<RoleRow | null> {
    let byId: RoleRow | null = null;
    let byCode: RoleRow | null = null;
    if (input.role_id) {
      byId = await findRoleById(executor, input.role_id);
      if (!byId) {
        throw appError.validation('Peran yang dipilih tidak ditemukan.', [{ field: 'role_id' }]);
      }
    }
    if (input.role) {
      byCode = await findRoleByCode(executor, normalizeRoleCodeInput(input.role));
      if (!byCode) {
        throw appError.validation('Peran yang dipilih tidak ditemukan.', [{ field: 'role' }]);
      }
    }
    if (byId && byCode && byId.id !== byCode.id) {
      throw appError.validation('Peran yang dikirim tidak konsisten.', [{ field: 'role_id' }]);
    }
    const resolved = byId ?? byCode;
    if (!resolved && required) {
      throw appError.validation('Peran wajib dipilih.', [{ field: 'role' }]);
    }
    return resolved;
  }

  private async assertActorCanAssignRole(
    actor: AuthUser,
    role: RoleRow,
    executor: DbExecutor,
  ): Promise<void> {
    if (actor.roleCode === 'owner') return;
    if (role.code === 'owner') {
      throw appError.forbidden('Anda tidak dapat memberikan peran Owner.');
    }
    const rolePermissions = await this.permissionsForRole(executor, role);
    if (!isPermissionSubset(rolePermissions, actor.permissions)) {
      throw appError.forbidden('Anda tidak dapat memberikan peran dengan izin yang melebihi izin Anda.');
    }
  }

  private async issueSession(
    executor: DbExecutor,
    user: UserRow,
    role: RoleRow,
    deviceInfo: string | null,
  ): Promise<SessionPayload> {
    const accessToken = await this.tokenService.signAccessToken({
      sub: user.id,
      role: role.code,
      username: user.username,
    });
    const refreshToken = this.tokenService.generateRefreshToken();
    await insertRefreshToken(executor, {
      userId: user.id,
      tokenHash: this.tokenService.hashRefreshToken(refreshToken),
      deviceInfo,
      expiresAt: this.tokenService.refreshExpiry(),
    });
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: this.tokenService.accessTokenTtlSeconds,
    };
  }

  async login(input: LoginInput, ipAddress: string | null): Promise<LoginResult> {
    const username = input.username.trim().toLowerCase();
    const rateKey = `${ipAddress ?? 'unknown'}:${username}`;
    const limit = this.rateLimiter.check(rateKey);
    if (!limit.allowed) {
      throw appError.rateLimited(
        `Terlalu banyak percobaan masuk. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
      );
    }

    const user = await findUserByUsername(this.db, username);
    const passwordOk = user
      ? await verifyPassword(input.password, user.passwordHash)
      : await verifyPassword(input.password, DUMMY_HASH);

    if (!user || !passwordOk || !user.isActive) {
      this.rateLimiter.recordFailure(rateKey);
      throw appError.unauthorized('Username atau password salah, atau akun sedang nonaktif.');
    }

    this.rateLimiter.reset(rateKey);
    const now = new Date();
    await touchLastLogin(this.db, user.id, now);
    const role = await this.resolveRoleForUser(this.db, user);
    const session = await this.issueSession(this.db, user, role, input.device_info ?? null);
    const authUser = await this.buildAuthUser(this.db, user);
    return {
      ...session,
      user: toAuthUserDto(authUser),
    };
  }

  async refresh(rawToken: string): Promise<SessionPayload> {
    const tokenHash = this.tokenService.hashRefreshToken(rawToken);
    return this.db.transaction(async (tx) => {
      const existing = await findRefreshTokenByHash(tx, tokenHash);
      if (!existing) throw appError.unauthorized('Refresh token tidak valid.');
      const locked = await findRefreshTokenByIdForUpdate(tx, existing.id);
      if (!locked || locked.revokedAt !== null || locked.expiresAt.getTime() <= Date.now()) {
        throw appError.unauthorized('Refresh token tidak valid atau sudah dicabut.');
      }
      const user = await findUserById(tx, locked.userId);
      if (!user || !user.isActive) {
        throw appError.unauthorized('Akun tidak aktif atau tidak ditemukan.');
      }
      const rotated = await revokeRefreshTokenById(tx, locked.id, new Date());
      if (!rotated) {
        throw appError.unauthorized('Refresh token sudah dicabut.');
      }
      const role = await this.resolveRoleForUser(tx, user);
      return this.issueSession(tx, user, role, locked.deviceInfo ?? null);
    });
  }

  async logout(rawToken: string | null): Promise<{ logged_out: true }> {
    if (rawToken) {
      const tokenHash = this.tokenService.hashRefreshToken(rawToken);
      await revokeRefreshTokenByHash(this.db, tokenHash, new Date());
    }
    return { logged_out: true };
  }

  async getAuthUser(id: string): Promise<AuthUser | null> {
    const user = await findUserById(this.db, id);
    if (!user || !user.isActive) return null;
    return this.buildAuthUser(this.db, user);
  }

  async me(userId: string): Promise<MeResponse> {
    const user = await findUserById(this.db, userId);
    if (!user || !user.isActive) throw appError.unauthorized();
    return toMeResponse(await this.buildAuthUser(this.db, user));
  }

  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    meta?: { ipAddress?: string | null },
  ): Promise<{ changed: true }> {
    if (input.confirm_password !== undefined && input.confirm_password !== input.new_password) {
      throw appError.validation('Konfirmasi kata sandi baru tidak sesuai.', [
        { field: 'confirm_password' },
      ]);
    }

    return this.db.transaction(async (tx) => {
      const user = await findUserByIdForUpdate(tx, userId);
      if (!user || !user.isActive) throw appError.unauthorized('Akun tidak aktif atau tidak ditemukan.');

      const currentMatches = await verifyPassword(input.current_password, user.passwordHash);
      if (!currentMatches) {
        throw appError.validation('Kata sandi saat ini tidak sesuai.', [
          { field: 'current_password' },
        ]);
      }

      const samePassword =
        input.new_password === input.current_password ||
        (await verifyPassword(input.new_password, user.passwordHash));
      if (samePassword) {
        throw appError.validation('Kata sandi baru harus berbeda dari kata sandi saat ini.', [
          { field: 'new_password' },
        ]);
      }

      const passwordHash = await hashPassword(input.new_password);
      await updateUserRow(tx, user.id, { passwordHash });
      const revokedSessions = await revokeRefreshTokensByUserId(tx, user.id, new Date());
      await this.systemService.recordAudit(
        {
          actorId: user.id,
          action: 'auth.change_password',
          entityType: 'user',
          entityId: user.id,
          metadata: {
            name: user.name,
            username: user.username,
            sessions_revoked: revokedSessions,
          },
          ipAddress: meta?.ipAddress ?? null,
        },
        tx,
      );
      return { changed: true as const };
    });
  }

  async listUsers(
    filters: { role?: string; roleId?: string; isActive?: boolean; q?: string },
    pagination: { limit: number; offset: number },
  ) {
    let roleIdFilter = filters.roleId;
    if (roleIdFilter) {
      const role = await findRoleById(this.db, roleIdFilter);
      if (!role) return { rows: [], total: 0 };
    } else if (filters.role) {
      const role = await findRoleByCode(this.db, normalizeRoleCodeInput(filters.role));
      if (!role) return { rows: [], total: 0 };
      roleIdFilter = role.id;
    }

    const { rows, total } = await listUsers(
      this.db,
      { roleId: roleIdFilter, isActive: filters.isActive, q: filters.q },
      pagination,
    );
    const allRoles = await listRolesOrdered(this.db);
    const roleMap = new Map(allRoles.map((role) => [role.id, role]));
    const dtos: UserDto[] = [];
    for (const row of rows) {
      const role = roleMap.get(row.roleId) ?? (await this.resolveRoleForUser(this.db, row));
      dtos.push(toUserDto(row, role));
    }
    return { rows: dtos, total };
  }

  async createUser(
    actor: AuthUser,
    input: CreateUserInput,
    meta?: { ipAddress?: string | null },
  ): Promise<UserDto> {
    const role = await this.resolveRoleFromInput(this.db, input, true);
    if (!role) throw appError.validation('Peran wajib dipilih.', [{ field: 'role' }]);
    await this.assertActorCanAssignRole(actor, role, this.db);

    const passwordHash = await hashPassword(input.password);
    let created: UserRow;
    try {
      created = await insertUser(this.db, {
        name: input.name,
        username: input.username.trim().toLowerCase(),
        passwordHash,
        role: legacyRoleForCode(role.code),
        roleId: role.id,
      });
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw appError.duplicateUsername();
      }
      if (isPgForeignKeyViolation(error)) {
        throw appError.validation('Peran yang dipilih tidak ditemukan.', [
          { field: input.role_id ? 'role_id' : 'role' },
        ]);
      }
      throw error;
    }
    await this.systemService.recordAudit({
      actorId: actor.id,
      action: 'user.create',
      entityType: 'user',
      entityId: created.id,
      metadata: {
        name: created.name,
        username: created.username,
        role: created.role,
        role_id: role.id,
        role_code: role.code,
      },
      ipAddress: meta?.ipAddress ?? null,
    });
    return toUserDto(created, role);
  }

  async updateUser(
    actor: AuthUser,
    userId: string,
    input: UpdateUserInput,
    meta?: { ipAddress?: string | null },
  ): Promise<UserDto> {
    const actorId = actor.id;

    const target = await findUserById(this.db, userId);
    if (!target) throw appError.notFound('Akun pengguna tidak ditemukan.');
    const targetRole = await this.resolveRoleForUser(this.db, target);
    const newRole = await this.resolveRoleFromInput(this.db, input, false);

    if (target.id === actorId) {
      if (input.is_active === false) {
        throw appError.validation('Anda tidak dapat menonaktifkan akun Anda sendiri.', [
          { field: 'is_active' },
        ]);
      }
      if (newRole && newRole.id !== targetRole.id) {
        throw appError.validation('Anda tidak dapat mengubah peran akun Anda sendiri.', [
          { field: 'role' },
        ]);
      }
    }

    if (actor.roleCode !== 'owner') {
      if (targetRole.code === 'owner') {
        throw appError.forbidden('Anda tidak dapat mengubah akun Owner.');
      }
      const targetMatrix = await this.permissionsForRole(this.db, targetRole);
      if (!isPermissionSubset(targetMatrix, actor.permissions)) {
        throw appError.forbidden('Anda tidak dapat mengubah akun dengan izin yang melebihi izin Anda.');
      }
      if (newRole) await this.assertActorCanAssignRole(actor, newRole, this.db);
    }

    const resolvedRole = newRole ?? targetRole;
    const patch: Partial<typeof usersTable.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (newRole) {
      patch.role = legacyRoleForCode(newRole.code);
      patch.roleId = newRole.id;
    }
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    if (input.password !== undefined) patch.passwordHash = await hashPassword(input.password);

    let updated: UserRow | null;
    try {
      updated = await this.db.transaction(async (tx) => {
        const mayReduceActiveOwner = patch.isActive === false || patch.roleId !== undefined;
        if (mayReduceActiveOwner) {
          await findRoleByCodeForUpdate(tx, 'owner');
        }
        const lockedTarget = await findUserByIdForUpdate(tx, userId);
        if (!lockedTarget) return null;
        const freshTargetRole = await this.resolveRoleForUser(tx, lockedTarget);
        const freshNextIsActive =
          input.is_active !== undefined ? input.is_active : lockedTarget.isActive;
        const freshRoleChangingAway =
          newRole !== null && newRole.id !== freshTargetRole.id;
        if (
          freshTargetRole.code === 'owner' &&
          lockedTarget.isActive &&
          (!freshNextIsActive || freshRoleChangingAway)
        ) {
          await lockActiveUsersByRoleId(tx, freshTargetRole.id);
          const otherOwners = await countOtherActiveUsersByRoleId(
            tx,
            freshTargetRole.id,
            lockedTarget.id,
          );
          if (otherOwners === 0) {
            throw appError.validation(
              'Owner aktif terakhir tidak dapat dinonaktifkan atau diubah perannya.',
              [{ field: freshNextIsActive ? 'role' : 'is_active' }],
            );
          }
        }
        const row = await updateUserRow(tx, userId, patch);
        if (!row) return null;
        await this.systemService.recordAudit(
          {
            actorId,
            action: 'user.update',
            entityType: 'user',
            entityId: row.id,
            metadata: {
              name: row.name,
              username: row.username,
              changed_fields: Object.keys(input),
              kata_sandi_diubah: input.password !== undefined,
              role_code: resolvedRole.code,
              before: {
                name: lockedTarget.name,
                username: lockedTarget.username,
                role_code: freshTargetRole.code,
                is_active: lockedTarget.isActive,
              },
              after: {
                name: row.name,
                username: row.username,
                role_code: resolvedRole.code,
                is_active: row.isActive,
              },
            },
            ipAddress: meta?.ipAddress ?? null,
          },
          tx,
        );
        return row;
      });
    } catch (error) {
      if (isPgForeignKeyViolation(error)) {
        throw appError.validation('Peran yang dipilih tidak ditemukan.', [
          { field: input.role_id ? 'role_id' : 'role' },
        ]);
      }
      throw error;
    }
    if (!updated) throw appError.notFound('Akun pengguna tidak ditemukan.');
    return toUserDto(updated, resolvedRole);
  }

  async getUsersBriefByIds(ids: string[]) {
    const rows = await findUsersByIds(this.db, ids);
    return new Map(rows.map((row) => [row.id, { id: row.id, name: row.name, username: row.username }]));
  }

  async getUserNamesByIds(ids: string[]) {
    const rows = await findUsersByIds(this.db, ids);
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
