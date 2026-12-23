import type { Database, DbExecutor } from '../../db/client';
import { appError } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';
import { isPgUniqueViolation } from '../../lib/http';
import type { RateLimiter } from '../../lib/rate-limit';
import type { TokenService } from '../../lib/tokens';
import type { AuthUser } from '../../types';
import type { SystemService } from '../system/service';
import type { users as usersTable } from './schema';
import type { CreateUserInput, LoginInput, UpdateUserInput, UserDto } from './dto';
import {
  findRefreshTokenByHash,
  findRefreshTokenByIdForUpdate,
  findUserById,
  findUsersByIds,
  findUserByUsername,
  insertRefreshToken,
  insertUser,
  listUsers,
  revokeRefreshTokenById,
  revokeRefreshTokenByHash,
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
  user: { id: string; name: string; username: string; role: 'owner' | 'kasir' };
};

function toUserDto(row: UserRow): UserDto {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: row.role,
    is_active: row.isActive,
    last_login_at: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    role: row.role,
    isActive: row.isActive,
  };
}

export class AuthService {
  constructor(
    private readonly db: Database,
    private readonly tokenService: TokenService,
    private readonly rateLimiter: RateLimiter,
    private readonly systemService: SystemService,
  ) {}

  private async issueSession(
    executor: DbExecutor,
    user: UserRow,
    deviceInfo: string | null,
  ): Promise<SessionPayload> {
    const accessToken = await this.tokenService.signAccessToken({
      sub: user.id,
      role: user.role,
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
    const session = await this.issueSession(this.db, user, input.device_info ?? null);
    return {
      ...session,
      user: { id: user.id, name: user.name, username: user.username, role: user.role },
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
      return this.issueSession(tx, user, locked.deviceInfo ?? null);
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
    return toAuthUser(user);
  }

  async me(userId: string): Promise<UserDto> {
    const user = await findUserById(this.db, userId);
    if (!user || !user.isActive) throw appError.unauthorized();
    return toUserDto(user);
  }

  async listUsers(
    filters: { role?: 'owner' | 'kasir'; isActive?: boolean; q?: string },
    pagination: { limit: number; offset: number },
  ) {
    const { rows, total } = await listUsers(this.db, filters, pagination);
    return { rows: rows.map(toUserDto), total };
  }

  async createUser(
    actorId: string,
    input: CreateUserInput,
    meta?: { ipAddress?: string | null },
  ): Promise<UserDto> {
    const passwordHash = await hashPassword(input.password);
    let created: UserRow;
    try {
      created = await insertUser(this.db, {
        name: input.name,
        username: input.username.trim().toLowerCase(),
        passwordHash,
        role: input.role,
      });
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw appError.duplicateUsername();
      }
      throw error;
    }
    await this.systemService.recordAudit({
      actorId,
      action: 'user.create',
      entityType: 'user',
      entityId: created.id,
      metadata: { username: created.username, role: created.role },
      ipAddress: meta?.ipAddress ?? null,
    });
    return toUserDto(created);
  }

  async updateUser(
    actorId: string,
    userId: string,
    input: UpdateUserInput,
    meta?: { ipAddress?: string | null },
  ): Promise<UserDto> {
    const target = await findUserById(this.db, userId);
    if (!target) throw appError.notFound('Akun pengguna tidak ditemukan.');

    if (target.id === actorId) {
      if (input.is_active === false) {
        throw appError.validation('Anda tidak dapat menonaktifkan akun Anda sendiri.', [
          { field: 'is_active' },
        ]);
      }
      if (input.role !== undefined && input.role !== target.role) {
        throw appError.validation('Anda tidak dapat mengubah peran akun Anda sendiri.', [
          { field: 'role' },
        ]);
      }
    }

    const patch: Partial<typeof usersTable.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.role !== undefined) patch.role = input.role;
    if (input.is_active !== undefined) patch.isActive = input.is_active;
    if (input.password !== undefined) patch.passwordHash = await hashPassword(input.password);

    const updated = await updateUserRow(this.db, userId, patch);
    if (!updated) throw appError.notFound('Akun pengguna tidak ditemukan.');
    await this.systemService.recordAudit({
      actorId,
      action: 'user.update',
      entityType: 'user',
      entityId: updated.id,
      metadata: { changed_fields: Object.keys(input) },
      ipAddress: meta?.ipAddress ?? null,
    });
    return toUserDto(updated);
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
