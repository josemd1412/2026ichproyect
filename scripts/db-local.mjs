/**
 * Base PostgreSQL local de desarrollo (D5, sin Docker): `npm run db:up | db:down | db:status | db:setup`.
 *
 * El clúster es propio del proyecto y vive en `${XDG_DATA_HOME:-~/.local/share}/safemine-pg`.
 * Puerto 5433 (cámbialo con `SAFEMINE_PG_PORT`), base `safemine`, solo 127.0.0.1.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import {
  PG_HOST,
  PG_USER,
  clusterUrl,
  initCluster,
  isRunning,
  pgBin,
  runningPort,
  startCluster,
  stopCluster,
} from './pg/cluster.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(
  process.env['XDG_DATA_HOME'] || join(homedir(), '.local', 'share'),
  'safemine-pg',
);
const DATABASE = 'safemine';
const PORT = Number(process.env['SAFEMINE_PG_PORT'] || 5433);

const log = (message) => console.log(`[db] ${message}`);

function psql(port, sql) {
  const connection = ['-h', PG_HOST, '-p', String(port), '-U', PG_USER, '-d', 'postgres'];
  return execFileSync(pgBin('psql'), ['-X', '-q', '-tA', ...connection, '-c', sql], {
    encoding: 'utf8',
  }).trim();
}

/** Enciende el clúster y crea la base si hace falta. Devuelve el puerto en uso. */
function up() {
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error('SAFEMINE_PG_PORT debe ser un puerto entre 1 y 65535.');
  }
  if (initCluster(DATA_DIR)) log(`Clúster creado en ${DATA_DIR}`);
  if (!isRunning(DATA_DIR)) startCluster(DATA_DIR, { port: PORT });
  const port = runningPort(DATA_DIR);
  if (port !== PORT) {
    log(
      `Aviso: ya estaba encendido en el puerto ${port}; para usar ${PORT} ejecuta antes db:down.`,
    );
  }
  if (psql(port, `SELECT 1 FROM pg_database WHERE datname = '${DATABASE}'`) !== '1') {
    psql(port, `CREATE DATABASE ${DATABASE}`);
    log(`Base "${DATABASE}" creada.`);
  }
  log(`PostgreSQL encendido: ${clusterUrl(port, DATABASE)}`);
  return port;
}

/** `npm run dev` usa el `.env` de la raíz: avisa si no apunta a la base local. */
function checkEnvFile(url) {
  const envPath = join(ROOT, '.env');
  const exists = existsSync(envPath);
  if (exists && parseEnv(readFileSync(envPath, 'utf8'))['DATABASE_URL'] === url) return;
  log(
    exists
      ? 'Aviso: la DATABASE_URL de tu .env no es la de la base local. Para `npm run dev` pon:'
      : 'Falta el .env (cp .env.example .env). Para `npm run dev` necesita:',
  );
  log(`  DATABASE_URL=${url}`);
}

function setup() {
  const url = clusterUrl(up(), DATABASE);
  // La URL va en el entorno: migraciones y seed nunca usan la del `.env` (que podría ser remota).
  const env = { ...process.env, DATABASE_URL: url };
  for (const script of ['db:deploy', 'db:seed']) {
    const result = spawnSync('npm', ['run', script, '-w', '@safemine/backend'], {
      cwd: ROOT,
      env,
      stdio: 'inherit',
    });
    if (result.status !== 0) throw new Error(`Falló ${script}.`);
  }
  log('Base local lista.');
  checkEnvFile(url);
}

function down() {
  log(stopCluster(DATA_DIR) ? 'PostgreSQL apagado.' : 'PostgreSQL ya estaba apagado.');
}

function status() {
  if (isRunning(DATA_DIR)) {
    log(`Encendido: ${clusterUrl(runningPort(DATA_DIR), DATABASE)}`);
  } else if (existsSync(join(DATA_DIR, 'PG_VERSION'))) {
    log('Apagado (enciéndelo con npm run db:up).');
  } else {
    log('No hay clúster local (créalo con npm run db:setup).');
  }
  log(`Datos: ${DATA_DIR}`);
}

const commands = { up, down, status, setup };
const command = commands[process.argv[2] ?? ''];
if (!command) {
  console.error(`Uso: node scripts/db-local.mjs ${Object.keys(commands).join(' | ')}`);
  process.exit(1);
}
try {
  command();
} catch (error) {
  console.error(`[db] ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
