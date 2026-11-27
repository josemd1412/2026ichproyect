/**
 * Resolución única de `DATABASE_URL` para la CLI de Prisma (prisma.config.ts) y para el cliente.
 *
 * Regla: una ruta SQLite relativa (`file:./dev.db`) se resuelve contra la carpeta `backend/`,
 * sin importar desde qué directorio se ejecute el comando (raíz del monorepo, `backend/`, Vitest).
 * Así la CLI y el adaptador `better-sqlite3` apuntan siempre al mismo archivo.
 *
 * Con PostgreSQL (D5) la URL no empieza con `file:` y se devuelve sin cambios.
 */
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Carpeta `backend/` (este archivo vive en `backend/src/db/`). */
export const BACKEND_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** URL por defecto si no hay `DATABASE_URL` en el entorno (coincide con `.env.example`). */
export const DEFAULT_DATABASE_URL = 'file:./dev.db';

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

/** Devuelve la URL con la ruta SQLite convertida en absoluta (`file:/abs/dev.db`). */
export function resolveDatabaseUrl(
  url: string = process.env['DATABASE_URL'] ?? DEFAULT_DATABASE_URL,
): string {
  if (!url.startsWith('file:')) return url;
  const path = url.slice('file:'.length);
  if (path === ':memory:' || isAbsolute(path)) return url;
  return `file:${resolve(BACKEND_DIR, path)}`;
}
