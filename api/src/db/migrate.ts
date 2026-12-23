import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDatabase } from './client';
import { loadConfig } from '../env';

async function main() {
  const config = loadConfig();
  const handle = createDatabase(config.databaseUrl, { max: 1 });
  try {
    await migrate(handle.db, {
      migrationsFolder: process.env.MIGRATIONS_DIR ?? './drizzle',
    });
    process.stdout.write('Migrations applied successfully.\n');
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  process.stderr.write(`Migration failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
