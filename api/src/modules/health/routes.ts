import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { sql } from 'drizzle-orm';
import type { Services } from '../../container';
import { jsonContent, okResponseSchema } from '../../lib/openapi';
import type { AppEnv } from '../../types';

const healthSchema = z.object({
  status: z.literal('ok'),
  database: z.literal('connected'),
  timestamp: z.string(),
});

export function createHealthRoutes(services: Services) {
  const app = new OpenAPIHono<AppEnv>();
  const route = createRoute({
    method: 'get',
    path: '/health',
    tags: ['health'],
    summary: 'Health check publik',
    responses: {
      200: { description: 'Sehat', ...jsonContent(okResponseSchema(healthSchema)) },
      500: { description: 'Database tidak terjangkau' },
    },
  });

  app.openapi(route, async (c) => {
    await services.db.execute(sql`select 1`);
    return c.json(
      {
        data: {
          status: 'ok',
          database: 'connected',
          timestamp: new Date().toISOString(),
        },
      },
      200,
    );
  });

  return app;
}
