/**
 * Base PostgreSQL propia para cada archivo de test: una copia de la plantilla migrada que prepara
 * `global-setup.ts`, así los archivos corren en paralelo sin pisarse.
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';

export interface TestDatabase {
  url: string;
  /** Borra la base. Llámalo después de desconectar Prisma. */
  drop: () => Promise<void>;
}

/** La misma URL del servidor apuntando a otra base. */
export function withDatabase(url: string, database: string): string {
  const result = new URL(url);
  result.pathname = `/${database}`;
  return result.toString();
}

export async function runAdminSql(adminUrl: string, sql: string): Promise<{ datname: string }[]> {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    return (await client.query<{ datname: string }>(sql)).rows;
  } finally {
    await client.end();
  }
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const { adminUrl, prefix, template } = inject('testDatabase');
  const name = `${prefix}_${randomBytes(6).toString('hex')}`;
  await runAdminSql(adminUrl, `CREATE DATABASE "${name}" TEMPLATE "${template}"`);
  return {
    url: withDatabase(adminUrl, name),
    drop: async () => {
      await runAdminSql(adminUrl, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    },
  };
}
