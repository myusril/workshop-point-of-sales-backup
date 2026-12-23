import { createHash, randomBytes } from 'node:crypto';
import { errors, SignJWT, jwtVerify } from 'jose';
import { appError } from './errors';

export type AccessTokenPayload = {
  sub: string;
  role: 'owner' | 'kasir';
  username: string;
};

export type TokenConfig = {
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
};

export class TokenService {
  private readonly secret: Uint8Array;
  private readonly config: TokenConfig;

  constructor(config: TokenConfig) {
    this.config = config;
    this.secret = new TextEncoder().encode(config.jwtSecret);
  }

  async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return new SignJWT({ role: payload.role, username: payload.username, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(payload.sub)
      .setIssuedAt()
      .setExpirationTime(`${this.config.accessTokenTtlSeconds}s`)
      .sign(this.secret);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const { payload } = await jwtVerify(token, this.secret, { algorithms: ['HS256'] });
      if (payload.typ !== 'access' || typeof payload.sub !== 'string') {
        throw appError.unauthorized('Token tidak valid.');
      }
      if (payload.role !== 'owner' && payload.role !== 'kasir') {
        throw appError.unauthorized('Token tidak valid.');
      }
      return {
        sub: payload.sub,
        role: payload.role,
        username: typeof payload.username === 'string' ? payload.username : '',
      };
    } catch (error) {
      if (error instanceof errors.JWTExpired) {
        throw appError.tokenExpired();
      }
      if (error instanceof Error && error.name === 'AppError') {
        throw error;
      }
      throw appError.unauthorized('Token tidak valid.');
    }
  }

  generateRefreshToken(): string {
    return `rt_${randomBytes(48).toString('base64url')}`;
  }

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  refreshExpiry(now = new Date()): Date {
    return new Date(now.getTime() + this.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  }

  get accessTokenTtlSeconds(): number {
    return this.config.accessTokenTtlSeconds;
  }
}
