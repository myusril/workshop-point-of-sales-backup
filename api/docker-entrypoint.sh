#!/bin/sh
set -e
node dist/db/migrate.js
if [ "${SEED_DEMO:-false}" = "true" ]; then
  node dist/seed.js
fi
exec node dist/index.js
