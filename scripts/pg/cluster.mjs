/**
 * Manejo de clústeres PostgreSQL locales sin Docker (D10), con `initdb` y `pg_ctl`.
 *
 * Lo usan la base de desarrollo (`scripts/db-local.mjs`), las pruebas del backend
 * (`backend/test/global-setup.ts`) y las capturas (`scripts/capturas/capturar.mjs`).
 *
 * Los clústeres escuchan solo en 127.0.0.1, sin socket Unix y sin contraseña (`trust`): sirven para
 * desarrollo y pruebas en la propia máquina, nunca para producción.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

export const PG_USER = 'safemine';
export const PG_HOST = '127.0.0.1';

/** Ruta de un binario de PostgreSQL: `PG_BIN`, el `PATH` o `pg_config --bindir` (Debian/Ubuntu). */
export function pgBin(name) {
  if (process.env['PG_BIN']) return join(process.env['PG_BIN'], name);
  const inPath = (process.env['PATH'] ?? '')
    .split(delimiter)
    .some((dir) => dir && existsSync(join(dir, name)));
  if (inPath) return name;
  const config = spawnSync('pg_config', ['--bindir'], { encoding: 'utf8' });
  const candidate = config.status === 0 ? join(config.stdout.trim(), name) : null;
  if (candidate && existsSync(candidate)) return candidate;
  throw new Error(
    `No se encontró "${name}". Instala el servidor de PostgreSQL o define PG_BIN con la carpeta de sus binarios.`,
  );
}

/** URL de conexión a una base de un clúster local. */
export function clusterUrl(port, database) {
  return `postgresql://${PG_USER}@${PG_HOST}:${port}/${database}`;
}

/** Un puerto TCP libre en 127.0.0.1. */
export function freePort() {
  return new Promise((ok, fail) => {
    const server = createServer();
    server.unref();
    server.on('error', fail);
    server.listen(0, PG_HOST, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => ok(port));
    });
  });
}

/** Crea el clúster en `dataDir` si todavía no existe. */
export function initCluster(dataDir) {
  if (existsSync(join(dataDir, 'PG_VERSION'))) return false;
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  execFileSync(
    pgBin('initdb'),
    [
      `--pgdata=${dataDir}`,
      `--username=${PG_USER}`,
      '--auth=trust',
      // Mismo resultado en cualquier máquina, sin depender de su configuración regional.
      '--encoding=UTF8',
      '--no-locale',
    ],
    { stdio: 'pipe' },
  );
  return true;
}

export function isRunning(dataDir) {
  if (!existsSync(join(dataDir, 'PG_VERSION'))) return false;
  return spawnSync(pgBin('pg_ctl'), ['status', '-D', dataDir], { stdio: 'ignore' }).status === 0;
}

/** Puerto en el que está escuchando un clúster encendido (4.ª línea de `postmaster.pid`). */
export function runningPort(dataDir) {
  return Number(readFileSync(join(dataDir, 'postmaster.pid'), 'utf8').split('\n')[3]);
}

/** Enciende el clúster y espera a que acepte conexiones. El registro queda en `server.log`. */
export function startCluster(dataDir, { port, settings = {} }) {
  const logFile = join(dataDir, 'server.log');
  const options = [
    `-p ${port}`,
    `-h ${PG_HOST}`,
    "-k ''",
    ...Object.entries(settings).map(([key, value]) => `-c ${key}=${value}`),
  ].join(' ');
  // `stdio: 'ignore'`: el servidor hereda las tuberías y dejaría colgado a quien las lea.
  const result = spawnSync(
    pgBin('pg_ctl'),
    ['start', '-w', '-D', dataDir, '-l', logFile, '-o', options],
    { stdio: 'ignore' },
  );
  if (result.status !== 0) {
    const log = existsSync(logFile) ? readFileSync(logFile, 'utf8').trim().split('\n') : [];
    throw new Error(
      [`No se pudo encender PostgreSQL en el puerto ${port}.`, ...log.slice(-5)].join('\n'),
    );
  }
}

/** Apaga solo el clúster de `dataDir`. */
export function stopCluster(dataDir, mode = 'fast') {
  if (!isRunning(dataDir)) return false;
  execFileSync(pgBin('pg_ctl'), ['stop', '-w', '-D', dataDir, '-m', mode], { stdio: 'pipe' });
  return true;
}

/**
 * Clúster desechable en una carpeta temporal y un puerto libre. `stop()` lo apaga y lo borra; también
 * se ejecuta solo si el proceso termina o recibe SIGINT/SIGTERM/SIGHUP.
 */
export async function startTemporaryCluster() {
  const dataDir = mkdtempSync(join(tmpdir(), 'safemine-pgtmp-'));
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  let stopped = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    process.off('exit', stop);
    for (const signal of signals) process.off(signal, onSignal);
    try {
      stopCluster(dataDir, 'immediate');
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  }
  function onSignal(signal) {
    stop();
    // Sin más manejadores, se repite la señal para que el proceso termine como lo haría sin este.
    if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
  }

  process.on('exit', stop);
  for (const signal of signals) process.on(signal, onSignal);

  try {
    initCluster(dataDir);
    const port = await freePort();
    startCluster(dataDir, {
      port,
      // Sin durabilidad (los datos se borran al terminar) y con margen para los tests en paralelo.
      settings: {
        fsync: 'off',
        synchronous_commit: 'off',
        full_page_writes: 'off',
        max_connections: 300,
      },
    });
    return { dataDir, port, url: clusterUrl(port, 'postgres'), stop };
  } catch (error) {
    stop();
    throw error;
  }
}
