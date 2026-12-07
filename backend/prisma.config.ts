/**
 * Configuración de la CLI de Prisma 7 (migrate, generate, seed).
 *
 * En Prisma 7 la URL de la base ya no va en `schema.prisma`: se declara aquí. El cliente en tiempo
 * de ejecución no lee este archivo; recibe la URL a través del *driver adapter* (src/db/client.ts).
 * Ambos usan `resolveDatabaseUrl`, así que apuntan a la misma base PostgreSQL.
 */
import { defineConfig } from 'prisma/config';
import { loadRootEnv, resolveDatabaseUrl } from './src/db/database-url';

loadRootEnv();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // `prisma migrate reset` y `prisma db seed` ejecutan este comando.
    seed: 'tsx prisma/seed/index.ts',
  },
  datasource: {
    url: resolveDatabaseUrl(),
  },
});
