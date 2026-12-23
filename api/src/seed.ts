import { createServices } from './container';
import { createDatabase } from './db/client';
import { loadConfig } from './env';
import { seedDemo } from './seed-data';

async function main() {
  const config = loadConfig();
  if (config.nodeEnv === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Demo seed ditolak di production. Set ALLOW_DEMO_SEED=true bila memang ingin menjalankan seed demo.',
    );
  }
  const handle = createDatabase(config.databaseUrl, { max: 1 });
  try {
    const services = createServices(handle.db, config);
    const result = await seedDemo(handle.db, services);
    process.stdout.write(
      `${JSON.stringify({ msg: 'Demo seed selesai (idempotent).', ...result }, null, 2)}\n`,
    );
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  process.stderr.write(`Seed failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
