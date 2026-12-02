/**
 * Acceso a la base de datos: *singleton* de PrismaClient y chequeo para `/health`.
 *
 * Prisma 7 exige un *driver adapter*: para SQLite se usa `@prisma/adapter-better-sqlite3`.
 * Para pasar a PostgreSQL (D5) solo cambia `createPrismaClient` (adaptador `@prisma/adapter-pg`) y
 * el `provider` del esquema; el resto del código usa el mismo cliente.
 */
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from './generated/client';
import { resolveDatabaseUrl } from './database-url';
import { PrismaPg } from '@prisma/adapter-pg';

export { PrismaClient };
export * from './generated/enums';

/** Crea un cliente nuevo. Úsalo en tests o scripts que necesiten su propia base (por ejemplo, temporal). */
export function createPrismaClient(databaseUrl?: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: resolveDatabaseUrl(databaseUrl) });
  return new PrismaClient({ adapter });
}

// Se guarda en globalThis para que `tsx watch` no abra una conexión nueva en cada recarga.
const globalForPrisma = globalThis as typeof globalThis & { __safeminePrisma?: PrismaClient };

/** Cliente compartido por todo el backend. Se crea en el primer uso con `DATABASE_URL`. */
export function getPrisma(): PrismaClient {
  globalForPrisma.__safeminePrisma ??= createPrismaClient();
  return globalForPrisma.__safeminePrisma;
}

/** Cierra el cliente compartido (al apagar el servidor o al final de un test). */
export async function disconnectPrisma(): Promise<void> {
  const client = globalForPrisma.__safeminePrisma;
  globalForPrisma.__safeminePrisma = undefined;
  await client?.$disconnect();
}

export type DbStatus = 'ok' | 'error';

/** Estado de la base para `GET /health`: ejecuta `SELECT 1` y nunca lanza. */
export async function checkDb(client: PrismaClient = getPrisma()): Promise<DbStatus> {
  try {
    await client.$queryRaw`SELECT 1`;
    return 'ok';
  } catch {
    return 'error';
  }
}


