import { createMiddleware } from 'hono/factory';
import type { Logger } from '../lib/logger';
import type { AppEnv } from '../types';

export function createRequestLogger(logger: Logger) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const requestId = c.req.header('x-request-id') ?? crypto.randomUUID();
    c.set('requestId', requestId);
    const startedAt = performance.now();
    let failed = false;
    try {
      await next();
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      const status = failed ? 500 : c.res.status;
      logger.info(
        {
          request_id: requestId,
          method: c.req.method,
          path: c.req.path,
          status,
          duration_ms: Math.round((performance.now() - startedAt) * 100) / 100,
        },
        'request completed',
      );
    }
  });
}
