// @ts-check
/**
 * Utilidades comunes de las pruebas técnicas (nodo EV1).
 *
 * Todo corre en la propia máquina: un PostgreSQL desechable propio (nunca la base local de
 * desarrollo ni una remota), el backend compilado en un puerto libre y, al terminar, se detiene
 * por su PID y se borra. No lee la `DATABASE_URL` del entorno ni la del `.env`.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg, release, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';
import { clusterUrl, freePort, initCluster, startCluster, stopCluster } from '../../pg/cluster.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const RAIZ = resolve(AQUI, '..', '..', '..');
export const BACKEND = join(RAIZ, 'backend');
export const RESULTADOS = join(RAIZ, 'scripts', 'evaluacion', 'resultados');
const TEMPORALES = join(
  process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache'),
  'safemine-eval',
);

/** PIN públicos del seed (backend/prisma/README.md). */
export const USUARIOS = {
  OP001: '1111',
  OP002: '1002',
  OP003: '1003',
  OP004: '1004',
  OP005: '1005',
  OP006: '1006',
  OP007: '1007',
  OP008: '1008',
  SUP001: '2222',
  SUP002: '2002',
  SUP003: '2003',
  SUP004: '2004',
  SUP005: '2005',
  SUP006: '2006',
  HSE001: '3333',
  BRI001: '5555',
  BRI002: '5002',
};

export const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Con Ctrl+C o `kill`, salir por `exit` para que se detengan el servidor y la base desechable.
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(senal, () => process.exit(130));

export function registro(prefijo) {
  return (mensaje) => console.log(`[${prefijo}] ${mensaje}`);
}

/** Opción `--nombre valor` de la línea de comandos. */
export function opcion(nombre, porDefecto) {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? (process.argv[i + 1] ?? porDefecto) : porDefecto;
}

/** Compila una vez (omitir con `--sin-build`). */
export function compilar() {
  if (process.argv.includes('--sin-build')) return;
  const r = spawnSync('npm', ['run', 'build'], { cwd: RAIZ, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('Falló npm run build');
}

function ejecutar(cmd, args, opciones) {
  const r = spawnSync(cmd, args, { stdio: 'pipe', encoding: 'utf8', ...opciones });
  if (r.status !== 0) throw new Error(`Falló ${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
}

/**
 * PostgreSQL desechable **con la durabilidad por defecto** (fsync encendido) y en disco, no en
 * `/tmp` (que suele estar en memoria): así las latencias no salen optimistas.
 */
async function baseDesechable() {
  mkdirSync(TEMPORALES, { recursive: true });
  const dataDir = mkdtempSync(join(TEMPORALES, 'pg-'));
  let detenida = false;
  const detener = () => {
    if (detenida) return;
    detenida = true;
    try {
      stopCluster(dataDir, 'immediate');
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  };
  process.on('exit', detener);
  try {
    initCluster(dataDir);
    const port = await freePort();
    startCluster(dataDir, { port });
    return { url: clusterUrl(port, 'postgres'), port, detener };
  } catch (error) {
    detener();
    throw error;
  }
}

async function esperarSalud(base) {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // Aún no escucha.
    }
    await espera(200);
  }
  throw new Error('El servidor no respondió en /api/health');
}

/**
 * Base desechable + seed completo + backend compilado (lo mismo que ejecuta `npm start`) en
 * modo producción. `env` agrega o cambia variables (proveedor del LLM, límites…).
 */
export async function levantarEntorno({ env: extra = {} } = {}) {
  const postgres = await baseDesechable();
  const tmp = mkdtempSync(join(TEMPORALES, 'servidor-'));
  const puerto = await freePort();
  const base = `http://127.0.0.1:${puerto}`;
  /** @type {NodeJS.ProcessEnv} */
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(puerto),
    LLM_PROVIDER: 'mock',
    LLM_MODEL: 'qwen2.5:3b',
    LLM_TIMEOUT_MS: '8000',
    JWT_SECRET: randomBytes(32).toString('hex'),
    DATABASE_URL: postgres.url,
    SEED_DEMO: '1',
    ...extra,
  };
  ejecutar('npx', ['prisma', 'migrate', 'deploy'], { cwd: BACKEND, env });
  ejecutar('npx', ['tsx', 'prisma/seed/index.ts'], { cwd: BACKEND, env });

  const salida = openSync(join(tmp, 'servidor.log'), 'w');
  const servidor = spawn(process.execPath, [join(BACKEND, 'dist', 'server.js')], {
    cwd: tmp,
    env,
    stdio: ['ignore', salida, salida],
  });
  const matar = () => {
    if (servidor.exitCode === null) servidor.kill('SIGKILL');
  };
  process.on('exit', matar);

  async function detener() {
    if (servidor.exitCode === null) {
      const cerrado = new Promise((ok) => servidor.once('exit', ok));
      servidor.kill('SIGTERM');
      await Promise.race([cerrado, espera(5000)]);
      matar();
    }
    closeSync(salida);
    postgres.detener();
    rmSync(tmp, { recursive: true, force: true });
  }

  try {
    await esperarSalud(base);
  } catch (error) {
    await detener();
    throw error;
  }
  return { base, puerto, detener };
}

/** Llamada a la API; devuelve el estado, el cuerpo y la duración (ms). No lanza por HTTP ≠ 2xx. */
export async function pedir(base, metodo, ruta, token, cuerpo) {
  const t0 = performance.now();
  const r = await fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await r.text();
  return {
    ok: r.ok,
    status: r.status,
    datos: texto ? JSON.parse(texto) : null,
    ms: performance.now() - t0,
  };
}

/** Como `pedir`, pero lanza si la respuesta no es 2xx. */
export async function api(base, metodo, ruta, token, cuerpo) {
  const r = await pedir(base, metodo, ruta, token, cuerpo);
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status}: ${JSON.stringify(r.datos)}`);
  return r.datos;
}

/** Inicio de sesión real con PIN. El servidor admite 20 por minuto y por IP: úsalo una vez. */
export function entrar(base, codigo) {
  return api(base, 'POST', '/api/auth/pin', null, { userId: codigo, pin: USUARIOS[codigo] });
}

/** Estado persistido del *store* de sesión (mismo formato que `scripts/capturas/`). */
export function sesionPersistida(auth) {
  return JSON.stringify({
    state: {
      token: auth?.token ?? null,
      expiraEn: auth?.expiraEn ?? null,
      user: auth?.user ?? null,
      profile: auth?.profile ?? null,
      sala: auth?.sala ?? null,
      consentAccepted: true,
      pendingConsents: null,
      lastUserCode: auth?.user?.codigo ?? null,
    },
    version: 1,
  });
}

/** Percentil por rango más cercano (sin interpolar). */
export function percentil(valores, p) {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.min(orden.length - 1, Math.max(0, Math.ceil((p / 100) * orden.length) - 1))];
}

export function resumen(valores) {
  const r1 = (v) => (v === null ? null : Math.round(v * 10) / 10);
  return {
    n: valores.length,
    min: r1(percentil(valores, 0)),
    p50: r1(percentil(valores, 50)),
    p90: r1(percentil(valores, 90)),
    max: r1(percentil(valores, 100)),
  };
}

export function equipo() {
  return {
    cpu: cpus()[0]?.model ?? 'desconocida',
    hilos: cpus().length,
    ramGiB: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
    kernel: release(),
    node: process.version,
  };
}

export const carga1min = () => Math.round((loadavg()[0] ?? 0) * 100) / 100;

/** Guarda el resultado en `scripts/evaluacion/resultados/<nombre>.json` (formato de Prettier). */
export async function guardar(nombre, datos) {
  mkdirSync(RESULTADOS, { recursive: true });
  const texto = JSON.stringify({ fecha: new Date().toISOString(), equipo: equipo(), ...datos });
  const archivo = join(RESULTADOS, `${nombre}.json`);
  writeFileSync(archivo, await format(texto, { parser: 'json' }));
  console.log(`Resultado guardado en ${archivo}`);
}
