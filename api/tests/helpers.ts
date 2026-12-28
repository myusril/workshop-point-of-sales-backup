import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import EmbeddedPostgres from 'embedded-postgres';
import { createApp, type AppType } from '../src/app';
import { createServices, type Services } from '../src/container';
import { createDatabase, type DatabaseHandle } from '../src/db/client';
import { loadConfig } from '../src/env';
import { silentLogger } from '../src/lib/logger';
import { seedDemo } from '../src/seed-data';

export type ApiResponse = {
  status: number;
  json: any;
  headers: Headers;
};

export type BinaryResponse = {
  status: number;
  body: Buffer;
  headers: Headers;
};

export type TestEnv = {
  app: AppType;
  services: Services;
  database: DatabaseHandle;
  seed: () => Promise<void>;
  request: (
    method: string,
    url: string,
    options?: {
      token?: string;
      body?: unknown;
      headers?: Record<string, string>;
    },
  ) => Promise<ApiResponse>;
  requestRaw: (
    method: string,
    url: string,
    options?: {
      token?: string;
      headers?: Record<string, string>;
    },
  ) => Promise<BinaryResponse>;
  login: (
    username: string,
    password: string,
    extra?: Record<string, unknown>,
  ) => Promise<{ token: string; refreshToken: string; user: any }>;
  close: () => Promise<void>;
};

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Could not determine free port'));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

export async function startTestEnv(): Promise<TestEnv> {
  const port = await getFreePort();
  const dataDir = mkdtempSync(path.join(tmpdir(), 'autopos-pg-'));
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    onLog: () => undefined,
    onError: () => undefined,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('autopos_test');

  const connectionString = `postgres://postgres:postgres@127.0.0.1:${port}/autopos_test`;
  const database = createDatabase(connectionString, { max: 5 });
  try {
    await migrate(database.db, {
      migrationsFolder: path.resolve(process.cwd(), 'drizzle'),
    });
  } catch (error) {
    await database.close();
    await pg.stop();
    rmSync(dataDir, { recursive: true, force: true });
    throw error;
  }

  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: connectionString,
    JWT_SECRET: 'test-secret-for-autopos-integration-tests-32chars',
    LOG_LEVEL: 'error',
    COOKIE_SECURE: 'false',
    RATE_LIMIT_MAX_ATTEMPTS: '10',
    RATE_LIMIT_WINDOW_MINUTES: '15',
  } as NodeJS.ProcessEnv);
  const services = createServices(database.db, config, silentLogger);
  const app = createApp(services);

  const request: TestEnv['request'] = async (method, url, options) => {
    const headers: Record<string, string> = { ...(options?.headers ?? {}) };
    if (options?.body !== undefined) headers['content-type'] = 'application/json';
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    const response = await app.request(url, {
      method,
      headers,
      body: options?.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await response.text();
    let json: unknown = null;
    if (text.length > 0) {
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
    }
    return { status: response.status, json, headers: response.headers };
  };

  const requestRaw: TestEnv['requestRaw'] = async (method, url, options) => {
    const headers: Record<string, string> = { ...(options?.headers ?? {}) };
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    const response = await app.request(url, { method, headers });
    const body = Buffer.from(await response.arrayBuffer());
    return { status: response.status, body, headers: response.headers };
  };

  const login: TestEnv['login'] = async (username, password, extra) => {
    const response = await request('POST', '/api/v1/auth/login', {
      body: { username, password, ...(extra ?? {}) },
    });
    if (response.status !== 200) {
      throw new Error(`Login failed for ${username}: ${response.status} ${JSON.stringify(response.json)}`);
    }
    return {
      token: response.json.data.access_token,
      refreshToken: response.json.data.refresh_token,
      user: response.json.data.user,
    };
  };

  let seeded = false;
  const seed = async () => {
    if (seeded) return;
    await seedDemo(database.db, services);
    seeded = true;
  };

  const close = async () => {
    await database.close();
    try {
      await pg.stop();
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  };

  return { app, services, database, seed, request, requestRaw, login, close };
}
