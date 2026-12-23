import { z } from 'zod';

const DEFAULT_JWT_SECRET = 'dev-only-insecure-secret-change-me-please-32chars';

const PLACEHOLDER_JWT_SECRETS = [
  DEFAULT_JWT_SECRET,
  'change-me-to-a-random-secret-at-least-32-characters',
  'replace-me-with-a-random-secret-at-least-32-characters',
];

function isPlaceholderJwtSecret(secret: string): boolean {
  const normalized = secret.trim().toLowerCase();
  if (PLACEHOLDER_JWT_SECRETS.some((value) => normalized === value.toLowerCase())) return true;
  return (
    normalized.includes('change-me') ||
    normalized.includes('replace-me') ||
    normalized.includes('dev-only') ||
    normalized.includes('your-secret') ||
    normalized.includes('your-secret-key')
  );
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://autopos:autopos@localhost:5432/autopos'),
  JWT_SECRET: z.string().min(32).default(DEFAULT_JWT_SECRET),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  COOKIE_SECURE: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['true', 'false']).optional(),
  ),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(1).max(10).default(1),
  RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
});

export type AppConfig = {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  corsOrigins: string[];
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  cookieSecure: boolean;
  trustProxy: boolean;
  trustProxyHops: number;
  rateLimitMaxAttempts: number;
  rateLimitWindowMinutes: number;
};

export function loadConfig(input: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(input);
  if (parsed.NODE_ENV === 'production' && isPlaceholderJwtSecret(parsed.JWT_SECRET)) {
    throw new Error(
      'JWT_SECRET must be set to a unique random value (not a placeholder) in production',
    );
  }
  const cookieSecure = parsed.COOKIE_SECURE
    ? parsed.COOKIE_SECURE === 'true'
    : parsed.NODE_ENV === 'production';
  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    jwtSecret: parsed.JWT_SECRET,
    accessTokenTtlSeconds: parsed.ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenTtlDays: parsed.REFRESH_TOKEN_TTL_DAYS,
    corsOrigins: parsed.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    logLevel: parsed.LOG_LEVEL,
    cookieSecure,
    trustProxy: parsed.TRUST_PROXY === 'true',
    trustProxyHops: parsed.TRUST_PROXY_HOPS,
    rateLimitMaxAttempts: parsed.RATE_LIMIT_MAX_ATTEMPTS,
    rateLimitWindowMinutes: parsed.RATE_LIMIT_WINDOW_MINUTES,
  };
}
