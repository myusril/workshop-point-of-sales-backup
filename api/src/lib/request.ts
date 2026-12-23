import { isIP } from 'node:net';
import type { Context } from 'hono';
import type { AppConfig } from '../env';

const MAX_IP_LENGTH = 45;

type RequestEnv = {
  incoming?: {
    socket?: {
      remoteAddress?: string;
    };
  };
};

export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (candidate.toLowerCase().startsWith('::ffff:')) {
    candidate = candidate.slice('::ffff:'.length);
  }
  if (candidate.length === 0 || candidate.length > MAX_IP_LENGTH) return null;
  return isIP(candidate) !== 0 ? candidate : null;
}

export type IpConfig = Pick<AppConfig, 'trustProxy' | 'trustProxyHops'>;

/**
 * Resolves the client IP used for rate-limit buckets and audit logs.
 *
 * By default only the TCP socket peer address is trusted; forwarding headers are
 * ignored so clients cannot rotate buckets with spoofed headers. When TRUST_PROXY
 * is enabled, the right-most `TRUST_PROXY_HOPS` entry of X-Forwarded-For (the
 * address appended by the trusted reverse proxy) is used, falling back to the
 * socket address. Non-IP or over-long header values are rejected.
 */
export function getClientIp(c: Context, config: IpConfig = { trustProxy: false, trustProxyHops: 1 }): string | null {
  const env = c.env as RequestEnv | undefined;
  const socketIp = normalizeIp(env?.incoming?.socket?.remoteAddress);

  if (!config.trustProxy) {
    return socketIp;
  }

  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    const index = parts.length - config.trustProxyHops;
    if (index >= 0) {
      const candidate = normalizeIp(parts[index]);
      if (candidate) return candidate;
    }
  }

  const realIp = normalizeIp(c.req.header('x-real-ip'));
  return realIp ?? socketIp;
}
