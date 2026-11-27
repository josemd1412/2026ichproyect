/**
 * Registro automático de módulos (monolito modular, D1).
 *
 * Convención: cada módulo vive en `src/modules/<nombre>/` y, si expone rutas HTTP o eventos,
 * exporta por defecto un plugin Fastify en `routes.ts`. Todos se montan bajo `/api`
 * (sin agregar el nombre de la carpeta al prefijo, porque las rutas de la API no siempre
 * coinciden con el módulo; por ejemplo, `profile` sirve `/me/profile`). `index.ts` queda libre
 * para la interfaz pública del módulo (arquitectura §9) y no se carga como plugin. Las carpetas
 * sin `routes.ts` (por ejemplo, llm-gateway o rules-classifier) se ignoran.
 *
 * Agregar un módulo no requiere editar `server.ts` ni `app.ts`.
 * En producción, `tsup` compila `src/modules/<nombre>/routes.ts` a `dist/modules/<nombre>/routes.js`.
 *
 * Nota: se usa un cargador propio (`import()` desde este archivo) en lugar de `@fastify/autoload`,
 * porque autoload importa los archivos con el cargador nativo de Node: con Vitest eso falla con los
 * imports sin extensión de TypeScript y además duplicaría las instancias de los módulos (y los mocks).
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

/** Tipo recomendado para el plugin de un módulo (`routes.ts`). */
export type AppModule = FastifyPluginAsyncZod;

export const API_PREFIX = '/api';

/** Nombres válidos del archivo de entrada de un módulo, en orden de preferencia. */
const ENTRY_FILES = ['routes.ts', 'routes.js', 'routes.mjs'];

export interface DiscoveredModule {
  name: string;
  file: string;
}

/** Busca `<dir>/<modulo>/routes.(ts|js|mjs)` (un solo nivel), en orden alfabético. */
export async function discoverModules(dir: string): Promise<DiscoveredModule[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const found: DiscoveredModule[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const entryFile = ENTRY_FILES.find((name) => existsSync(join(dir, entry.name, name)));
    if (entryFile) found.push({ name: entry.name, file: join(dir, entry.name, entryFile) });
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

export interface ModulesOptions {
  /** Carpeta con los módulos. Si no existe, no se carga ninguno. */
  dir: string;
  /** Plugins adicionales (por ejemplo, en tests) que también se montan bajo `/api`. */
  extra?: FastifyPluginAsync[];
}

export async function registerModules(
  app: FastifyInstance,
  options: ModulesOptions,
): Promise<void> {
  const { dir, extra = [] } = options;
  const modules = await discoverModules(dir);
  if (modules.length === 0) {
    app.log.info({ dir }, 'No se encontraron módulos; el servidor arranca sin módulos.');
  }

  await app.register(
    async (api) => {
      for (const { name, file } of modules) {
        const loaded = (await import(pathToFileURL(file).href)) as { default?: unknown };
        if (typeof loaded.default !== 'function') {
          throw new Error(
            `El módulo "${name}" debe exportar por defecto un plugin Fastify en ${file}.`,
          );
        }
        await api.register(loaded.default as FastifyPluginAsync);
        api.log.debug({ module: name }, 'Módulo registrado');
      }
      for (const plugin of extra) {
        await api.register(plugin);
      }
    },
    { prefix: API_PREFIX },
  );
}
