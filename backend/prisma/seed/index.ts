/**
 * Orquestador del seed. Ejecuta, en orden alfabético, cada módulo `NN-nombre.ts` de esta carpeta
 * (por ejemplo `00-base.ts`, `10-protocols.ts`, `20-reports.ts`). Cada módulo exporta por defecto
 * un `SeedModule`. Para agregar datos basta con crear un archivo nuevo: este orquestador no se edita,
 * y los módulos que todavía no existen simplemente no se ejecutan.
 *
 * Uso: `npm run db:seed` (o `npm run seed` desde la raíz).
 */
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPrismaClient, type PrismaClient } from '../../src/db/client';
import { loadRootEnv } from '../../src/db/database-url';
import type { SeedModule } from './types';

const SEED_DIR = dirname(fileURLToPath(import.meta.url));
const MODULE_PATTERN = /^\d{2}-[\w-]+\.ts$/;

/** Nombres de los módulos del seed en el orden en que se ejecutan. */
export function listSeedModules(dir: string = SEED_DIR): string[] {
  return readdirSync(dir)
    .filter((file) => MODULE_PATTERN.test(file))
    .sort();
}

/** Ejecuta todos los módulos del seed sobre el cliente dado. */
export async function runSeed(
  prisma: PrismaClient,
  log: (message: string) => void = console.log,
): Promise<void> {
  for (const file of listSeedModules()) {
    const mod = (await import(pathToFileURL(resolve(SEED_DIR, file)).href)) as {
      default?: SeedModule;
    };
    if (typeof mod.default !== 'function') {
      throw new Error(`El módulo de seed ${file} no exporta por defecto una función.`);
    }
    await mod.default({ prisma, log });
  }
}

// Punto de entrada al ejecutarse directamente (tsx prisma/seed/index.ts).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadRootEnv();
  const prisma = createPrismaClient();
  try {
    await runSeed(prisma);
    console.log('Seed completado.');
  } finally {
    await prisma.$disconnect();
  }
}
