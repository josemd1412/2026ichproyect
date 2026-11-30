/**
 * Fábrica de la aplicación: arma Fastify + plugins + Socket.IO + módulos sin llamar a `listen`,
 * para poder probarla con `app.inject` (arquitectura §4, §9 y §10).
 */
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppConfig } from './config/env';
import { registerAuth } from './plugins/auth';
import { healthRoutes, registerHealthRegistry } from './plugins/health';
import { API_PREFIX, registerModules } from './plugins/modules';
import { registerSocket } from './plugins/socket';
import { registerSpa } from './plugins/spa';

// En desarrollo este archivo está en `src/` y en producción queda empaquetado en `dist/server.js`:
// en ambos casos `modules/` es hermana y `frontend/dist` está dos niveles arriba.
const here = dirname(fileURLToPath(import.meta.url));

export interface BuildAppOptions {
  config: AppConfig;
  /** Carpeta de módulos (por defecto `src/modules` o `dist/modules`). */
  modulesDir?: string;
  /** Carpeta de la PWA compilada (por defecto `frontend/dist`). */
  staticDir?: string;
  /** Plugins extra montados bajo `/api` (útil en tests). */
  extraModules?: FastifyPluginAsync[];
  /** Activa el logger de Fastify (por defecto: sí, salvo en NODE_ENV=test). */
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config } = options;
  const isDev = config.NODE_ENV !== 'production';

  const app = Fastify({
    logger:
      (options.logger ?? config.NODE_ENV !== 'test') ? { level: isDev ? 'info' : 'warn' } : false,
  });

  // Validación y serialización con los esquemas Zod (los mismos que usa el frontend vía @safemine/shared).
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Compresión brotli/gzip según `accept-encoding` (EVF.5, hallazgo EVF-05): cubre los estáticos de la
  // PWA y las respuestas JSON o CSV de la API. Se registra antes que cualquier ruta para que aplique a
  // todas. Brotli usa calidad 4 (valor por defecto del plugin), rápida para comprimir al vuelo.
  // Se prefirió a precomprimir en el build (`.br`/`.gz` + `preCompressed`) porque un solo plugin
  // cubre también la API y no agrega pasos al build; el costo de CPU es bajo con pocos usuarios.
  // Socket.IO no pasa por aquí: engine.io atiende `/socket.io/` directamente en `app.server`.
  await app.register(compress, { global: true, encodings: ['br', 'gzip'] });

  if (isDev) {
    await app.register(cors, { origin: true, credentials: true });
  }

  // Registrado sin límite global: cada módulo lo activa por ruta con `config: { rateLimit: { max, timeWindow } }`.
  await app.register(rateLimit, { global: false });

  await registerAuth(app, config.JWT_SECRET);
  registerHealthRegistry(app);
  registerSocket(app, { cors: isDev });

  await app.register(healthRoutes(config.LLM_PROVIDER), { prefix: API_PREFIX });
  await registerModules(app, {
    dir: options.modulesDir ?? resolve(here, 'modules'),
    extra: options.extraModules,
  });
  await registerSpa(app, options.staticDir ?? resolve(here, '../../frontend/dist'));

  return app;
}
