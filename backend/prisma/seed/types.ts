/**
 * Contrato de los módulos del seed. Cada archivo `NN-nombre.ts` de esta carpeta exporta por defecto
 * una función `SeedModule`; el orquestador (index.ts) los ejecuta en orden por nombre.
 */
import type { PrismaClient } from '../../src/db/client';

export interface SeedContext {
  prisma: PrismaClient;
  /** Escribe una línea de progreso (en los tests se silencia). */
  log: (message: string) => void;
}

export type SeedModule = (ctx: SeedContext) => Promise<void>;
