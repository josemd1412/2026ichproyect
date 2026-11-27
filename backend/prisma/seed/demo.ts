/**
 * Interruptor de los datos simulados de la demo (BE12). No es un módulo del seed (su nombre no
 * empieza con `NN-`), así que el orquestador no lo ejecuta.
 *
 * `npm run seed` siempre carga los datos simulados. En los tests (Vitest define `VITEST`) se omiten,
 * porque las pruebas de los demás módulos esperan la base mínima de `00-base`, `05-brigada` y
 * `10-protocols` y cuentan filas exactas; el test del seed los activa con `SEED_DEMO=1`.
 * `SEED_DEMO=0` también permite cargar solo la base mínima fuera de los tests.
 */
import type { SeedModule } from './types';

export function demoDataEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env['SEED_DEMO'] === '1') return true;
  if (env['SEED_DEMO'] === '0') return false;
  return !env['VITEST'];
}

/** Envuelve un módulo de datos simulados para que respete `demoDataEnabled`. */
export function demoModule(module: SeedModule): SeedModule {
  return async (ctx) => {
    if (demoDataEnabled()) await module(ctx);
  };
}
