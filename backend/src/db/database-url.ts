/**
 * Resolución única de `DATABASE_URL` (PostgreSQL, D5) para la CLI de Prisma (prisma.config.ts) y para
 * el cliente.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Carpeta `backend/` (este archivo vive en `backend/src/db/`). Solo vale al ejecutar el código fuente
 * (CLI de Prisma, seed, tests): en el paquete de `dist/` apunta a otra carpeta. El servidor compilado
 * no la usa; carga el `.env` en `server.ts`.
 */
export const BACKEND_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Base local de `npm run db:setup`, si no hay `DATABASE_URL` (coincide con `.env.example`). */
export const DEFAULT_DATABASE_URL = 'postgresql://safemine@127.0.0.1:5433/safemine';

/**
 * Carga el `.env` de la raíz del monorepo si existe y la variable aún no está definida.
 * Usa `process.loadEnvFile` (Node ≥ 20.12) para no depender de `dotenv`.
 */
export function loadRootEnv(): void {
  const envPath = resolve(BACKEND_DIR, '..', '.env');
  if (process.env['DATABASE_URL'] === undefined && existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

export function resolveDatabaseUrl(
  url: string = process.env['DATABASE_URL'] ?? DEFAULT_DATABASE_URL,
): string {
  return url;
}
