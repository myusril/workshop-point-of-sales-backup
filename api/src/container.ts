import type { AppConfig } from './env';
import type { Database } from './db/client';
import { createLogger, type Logger } from './lib/logger';
import { MemoryRateLimiter } from './lib/rate-limit';
import { TokenService } from './lib/tokens';
import { AuthService } from './modules/auth/service';
import { RoleService } from './modules/auth/role-service';
import { CatalogService } from './modules/catalog/service';
import { CrmService } from './modules/crm/service';
import { PosService } from './modules/pos/service';
import { ReportsService } from './modules/reports/service';
import { AuditService } from './modules/system/audit-service';
import { SystemService } from './modules/system/service';

export function createServices(db: Database, config: AppConfig, logger?: Logger) {
  const log = logger ?? createLogger(config.logLevel);
  const rateLimiter = new MemoryRateLimiter(
    config.rateLimitMaxAttempts,
    config.rateLimitWindowMinutes * 60_000,
  );
  const tokenService = new TokenService({
    jwtSecret: config.jwtSecret,
    accessTokenTtlSeconds: config.accessTokenTtlSeconds,
    refreshTokenTtlDays: config.refreshTokenTtlDays,
  });

  const system = new SystemService(db);
  const audit = new AuditService(db);
  const roles = new RoleService(db, system);
  const auth = new AuthService(db, tokenService, rateLimiter, system);
  const posHolder: { current?: PosService } = {};
  const crm = new CrmService(db, system, () => {
    if (!posHolder.current) throw new Error('PosService is not initialised yet');
    return posHolder.current;
  });
  const catalog = new CatalogService(db, system, (ids) => auth.getUserNamesByIds(ids));
  const pos = new PosService(db, catalog, crm, system, auth);
  posHolder.current = pos;
  const reports = new ReportsService(pos, catalog, system);

  return {
    db,
    config,
    logger: log,
    tokenService,
    rateLimiter,
    auth,
    roles,
    system,
    audit,
    catalog,
    crm,
    pos,
    reports,
  };
}

export type Services = ReturnType<typeof createServices>;
