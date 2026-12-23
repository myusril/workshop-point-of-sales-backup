import { serve } from '@hono/node-server';
import { sql } from 'drizzle-orm';
import { createApp } from './app';
import { createServices } from './container';
import { createDatabase } from './db/client';
import { loadConfig } from './env';

async function main() {
  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);
  const services = createServices(database.db, config);

  try {
    await database.db.execute(sql`select 1`);
  } catch (error) {
    services.logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      'database connection check failed',
    );
  }

  const app = createApp(services);
  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
    },
    (info) => {
      services.logger.info(
        { port: info.port, env: config.nodeEnv },
        'AutoPOS API listening',
      );
    },
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    services.logger.info({ signal }, 'shutting down');
    server.close(async () => {
      await database.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  process.stderr.write(
    `${JSON.stringify({ level: 'error', msg: 'fatal startup error', error: error instanceof Error ? error.stack : String(error) })}\n`,
  );
  process.exit(1);
});
