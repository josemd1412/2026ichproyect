/**
 * Punto de entrada del backend: carga la configuración, arma la app y escucha en `PORT`.
 * Cierra de forma ordenada con SIGINT / SIGTERM (Socket.IO, Fastify y los hooks onClose de los módulos).
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import { ConfigError, loadConfig } from './config/env';

/** Carga el primer `.env` que exista: el del directorio actual o el de la raíz del monorepo. */
function loadEnvFile(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [resolve(process.cwd(), '.env'), resolve(here, '../../.env')];
  const file = candidates.find((path) => existsSync(path));
  if (file) process.loadEnvFile(file);
}

async function main(): Promise<void> {
  loadEnvFile();

  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const app = await buildApp({ config });

  let closing = false;
  const shutdown = async (signal: NodeJS.Signals) => {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, 'Cerrando el servidor…');
    const forceExit = setTimeout(() => {
      app.log.error('El cierre tardó demasiado; se fuerza la salida.');
      process.exit(1);
    }, 10_000);
    forceExit.unref();
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      app.log.error(error, 'Error al cerrar el servidor');
      process.exit(1);
    }
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  try {
    await app.listen({ port: config.PORT, host: config.HOST });
    app.log.info(
      `SafeMine Hands-Free escuchando en el puerto ${config.PORT} (LLM: ${config.LLM_PROVIDER})`,
    );
  } catch (error) {
    app.log.error(error, 'No se pudo iniciar el servidor');
    process.exit(1);
  }
}

void main();
