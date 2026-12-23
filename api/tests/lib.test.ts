import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/env';
import { canonicalJson, sha256Hex } from '../src/lib/canonical-json';
import { getClientIp, normalizeIp } from '../src/lib/request';
import { createLogger } from '../src/lib/logger';
import { formatPlate, normalizePlate } from '../src/lib/plate';
import { normalizePhone } from '../src/lib/phone';
import {
  isValidDateOnly,
  todayWib,
  wibDayStart,
  wibInvoiceDate,
  wibNextDayStart,
} from '../src/lib/time';

describe('plate & phone normalisation', () => {
  it('formats and normalises Indonesian plates', () => {
    expect(formatPlate('b 1234-abc ')).toBe('B 1234 ABC');
    expect(normalizePlate('b 1234-abc ')).toBe('B1234ABC');
    expect(formatPlate('B 5678 XYZ')).toBe('B 5678 XYZ');
    expect(normalizePlate('b 5678 xyz')).toBe('B5678XYZ');
    expect(formatPlate('AB 12 CD')).toBe('AB 12 CD');
    expect(normalizePlate('  ')).toBe('');
  });

  it('normalises phone numbers to digits with leading 0', () => {
    expect(normalizePhone('0812-3456-7890')).toBe('081234567890');
    expect(normalizePhone('+62 812 3456 7890')).toBe('081234567890');
    expect(normalizePhone('6281234567890')).toBe('081234567890');
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('---')).toBeNull();
  });
});

describe('WIB time helpers', () => {
  it('maps WIB calendar days to UTC boundaries', () => {
    expect(wibDayStart('2026-12-22').toISOString()).toBe('2026-12-21T17:00:00.000Z');
    expect(wibNextDayStart('2026-12-22').toISOString()).toBe('2026-12-22T17:00:00.000Z');
    expect(todayWib(new Date('2026-12-21T16:59:59.999Z'))).toBe('2026-12-21');
    expect(todayWib(new Date('2026-12-21T17:00:00.000Z'))).toBe('2026-12-22');
    expect(wibInvoiceDate(new Date('2026-12-21T17:00:00.000Z'))).toBe('20261222');
  });

  it('validates calendar dates strictly', () => {
    expect(isValidDateOnly('2026-12-22')).toBe(true);
    expect(isValidDateOnly('2026-02-30')).toBe(false);
    expect(isValidDateOnly('2026-13-01')).toBe(false);
    expect(isValidDateOnly('22-12-2026')).toBe(false);
  });
});

describe('canonical JSON', () => {
  it('sorts keys recursively and ignores undefined values deterministically', () => {
    const a = { b: 1, a: { z: [1, { y: 2, x: 3 }], c: null }, skip: undefined };
    const b = { a: { c: null, z: [1, { x: 3, y: 2 }] }, b: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe('{"a":{"c":null,"z":[1,{"x":3,"y":2}]},"b":1}');
    expect(sha256Hex(canonicalJson(a))).toHaveLength(64);
  });
});

describe('structured logger', () => {
  it('redacts sensitive fields and never logs raw request bodies', () => {
    const writes: string[] = [];
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
      writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
      return true;
    });
    try {
      const logger = createLogger('debug');
      logger.info(
        {
          method: 'POST',
          password: 'super-secret',
          password_hash: 'hash',
          access_token: 'jwt',
          refresh_token: 'rt_x',
          headers: { authorization: 'Bearer jwt', cookie: 'refresh_token=rt_x' },
          nested: { password: 'inner' },
        },
        'request completed',
      );
    } finally {
      spy.mockRestore();
    }
    const output = writes.join('');
    expect(output).toContain('request completed');
    for (const secret of ['super-secret', 'jwt', 'rt_x', 'refresh_token=rt_x', 'inner']) {
      expect(output).not.toContain(secret);
    }
    expect(output).toContain('[redacted]');
  });
});

describe('environment validation', () => {
  const strongSecret = 'Zx9Q2mK7vL4pR8sT1uW6yB3nC5dF0gH2jK4lM6nP8qR';

  it('rejects placeholder or default JWT secrets in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toThrow();
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'change-me-to-a-random-secret-at-least-32-characters',
      } as NodeJS.ProcessEnv),
    ).toThrow();
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'dev-only-insecure-secret-change-me-please-32chars',
      } as NodeJS.ProcessEnv),
    ).toThrow();
  });

  it('derives COOKIE_SECURE from NODE_ENV and allows explicit override', () => {
    const production = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: strongSecret,
    } as NodeJS.ProcessEnv);
    expect(production.cookieSecure).toBe(true);
    expect(production.trustProxy).toBe(false);

    const emptyCookie = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: strongSecret,
      COOKIE_SECURE: '',
    } as NodeJS.ProcessEnv);
    expect(emptyCookie.cookieSecure).toBe(true);

    const explicitFalse = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: strongSecret,
      COOKIE_SECURE: 'false',
    } as NodeJS.ProcessEnv);
    expect(explicitFalse.cookieSecure).toBe(false);

    const dev = loadConfig({ NODE_ENV: 'development' } as NodeJS.ProcessEnv);
    expect(dev.cookieSecure).toBe(false);
  });
});

describe('client IP resolution', () => {
  type IpContext = Parameters<typeof getClientIp>[0];

  const makeContext = (
    socketIp: string | undefined,
    headers: Record<string, string> = {},
  ): IpContext =>
    ({
      env: socketIp ? { incoming: { socket: { remoteAddress: socketIp } } } : {},
      req: {
        header: (name: string) => headers[name.toLowerCase()],
      },
    }) as unknown as IpContext;

  it('validates and bounds IP strings', () => {
    expect(normalizeIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIp('2001:db8::1')).toBe('2001:db8::1');
    expect(normalizeIp('not-an-ip')).toBeNull();
    expect(normalizeIp('1'.repeat(46))).toBeNull();
    expect(normalizeIp(null)).toBeNull();
  });

  it('ignores forwarding headers unless trustProxy is enabled', () => {
    const ctx = makeContext('::ffff:10.0.0.5', {
      'x-forwarded-for': '1.2.3.4',
      'x-real-ip': '5.6.7.8',
    });
    expect(getClientIp(ctx)).toBe('10.0.0.5');
    expect(getClientIp(ctx, { trustProxy: false, trustProxyHops: 1 })).toBe('10.0.0.5');
  });

  it('uses the right-most trusted hop when trustProxy is enabled', () => {
    const ctx = makeContext('10.0.0.5', {
      'x-forwarded-for': '9.9.9.9, 203.0.113.10, 198.51.100.7',
    });
    expect(getClientIp(ctx, { trustProxy: true, trustProxyHops: 1 })).toBe('198.51.100.7');
    expect(getClientIp(ctx, { trustProxy: true, trustProxyHops: 2 })).toBe('203.0.113.10');
    const invalidHeader = makeContext('10.0.0.5', {
      'x-forwarded-for': 'not-an-ip',
      'x-real-ip': '203.0.113.20',
    });
    expect(getClientIp(invalidHeader, { trustProxy: true, trustProxyHops: 1 })).toBe('203.0.113.20');
    const longHeader = makeContext('10.0.0.5', { 'x-forwarded-for': '1'.repeat(100) });
    expect(getClientIp(longHeader, { trustProxy: true, trustProxyHops: 1 })).toBe('10.0.0.5');
  });
});
