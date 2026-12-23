export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_WEIGHT: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'passwordHash',
  'token',
  'access_token',
  'refresh_token',
  'accessToken',
  'refreshToken',
  'authorization',
  'cookie',
  'set-cookie',
]);

export type LogContext = Record<string, unknown>;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redact(entry, depth + 1));
  }
  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    output[key] = SENSITIVE_KEYS.has(key) ? '[redacted]' : redact(entry, depth + 1);
  }
  return output;
}

export interface Logger {
  debug(context: LogContext, message: string): void;
  info(context: LogContext, message: string): void;
  warn(context: LogContext, message: string): void;
  error(context: LogContext, message: string): void;
}

export function createLogger(level: LogLevel): Logger {
  const threshold = LEVEL_WEIGHT[level];
  const emit = (entryLevel: LogLevel, context: LogContext, message: string) => {
    if (LEVEL_WEIGHT[entryLevel] < threshold) return;
    const line = JSON.stringify({
      time: new Date().toISOString(),
      level: entryLevel,
      msg: message,
      ...(redact(context) as Record<string, unknown>),
    });
    if (entryLevel === 'error' || entryLevel === 'warn') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  };
  return {
    debug: (context, message) => emit('debug', context, message),
    info: (context, message) => emit('info', context, message),
    warn: (context, message) => emit('warn', context, message),
    error: (context, message) => emit('error', context, message),
  };
}

export const silentLogger: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
