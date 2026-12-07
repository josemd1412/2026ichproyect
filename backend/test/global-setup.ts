/**
 * Preparación única de las pruebas del backend: un PostgreSQL con una base plantilla ya migrada, que
 * cada archivo de test copia con `createTestDatabase` (test/database.ts).
 *
 * Sin `TEST_DATABASE_URL` levanta un clúster desechable y lo borra al terminar (también si fallan
 * los tests). Con `TEST_DATABASE_URL` usa ese servidor (el usuario debe poder crear bases) y al
 * terminar borra solo las bases que creó.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import type { TestProject } from 'vitest/node';
import { startTemporaryCluster } from '../../scripts/pg/cluster.mjs';
import { BACKEND_DIR } from '../src/db/database-url';
import { runAdminSql, withDatabase } from './database';

declare module 'vitest' {
  export interface ProvidedContext {
    testDatabase: { adminUrl: string; prefix: string; template: string };
  }
}

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const external = process.env['TEST_DATABASE_URL'];
  const cluster = external ? undefined : await startTemporaryCluster();
  const adminUrl = external || cluster!.url;
  const prefix = `safemine_test_${randomBytes(4).toString('hex')}`;
  const template = `${prefix}_template`;

  async function teardown(): Promise<void> {
    if (cluster) return cluster.stop();
    const rows = await runAdminSql(
      adminUrl,
      `SELECT datname FROM pg_database WHERE starts_with(datname, '${prefix}')`,
    );
    for (const { datname } of rows) {
      await runAdminSql(adminUrl, `DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
    }
  }

  try {
    await runAdminSql(adminUrl, `CREATE DATABASE "${template}"`);
    execFileSync(resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma'), ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: withDatabase(adminUrl, template) },
      stdio: 'pipe',
    });
  } catch (error) {
    await teardown();
    throw error;
  }

  project.provide('testDatabase', { adminUrl, prefix, template });
  return teardown;
}
