// @ts-check
/* global window, document, location -- usados dentro de page.evaluate (navegador) */
/**
 * Capturas de pantalla reproducibles para la PC3 (nodo PQ1 del grafo).
 *
 * 1. Levanta un PostgreSQL desechable (`scripts/pg/cluster.mjs`), aplica las migraciones y carga el seed completo (SEED_DEMO=1).
 * 2. Compila (salvo `--sin-build`) y levanta el servidor con LLM_PROVIDER=mock en un puerto libre.
 * 3. Abre Chromium del sistema (/usr/bin/chromium, sin descargar navegadores) con puppeteer-core.
 * 4. Inicia sesión por API y deja la sesión en `localStorage` (`safemine.session`).
 * 5. Simula la voz con un `SpeechRecognition` falso (ver `voz-simulada.js` y el README).
 * 6. Guarda los PNG en documentation/entregables/capturas/.
 * 7. Detiene el servidor por su PID y apaga y borra el PostgreSQL desechable.
 *
 * Uso: `npm run capturas` (o `npm run capturas -- --sin-build --solo P02,P03`).
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { freePort, startTemporaryCluster } from '../pg/cluster.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');
const BACKEND = join(RAIZ, 'backend');
const SALIDA = join(RAIZ, 'documentation', 'entregables', 'capturas');
const CHROMIUM = process.env['CHROMIUM_PATH'] ?? '/usr/bin/chromium';
const VOZ_SIMULADA = readFileSync(join(AQUI, 'voz-simulada.js'), 'utf8');

const CELULAR = { width: 360, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1 };

const args = process.argv.slice(2);
const sinBuild = args.includes('--sin-build');
const soloArg = args.indexOf('--solo');
const solo = soloArg >= 0 ? new Set((args[soloArg + 1] ?? '').split(',')) : null;

/** @type {string[]} */
const generadas = [];
/** @type {{ nombre: string, motivo: string }[]} */
const pendientes = [];

function log(mensaje) {
  console.log(`[capturas] ${mensaje}`);
}

function ejecutar(cmd, cmdArgs, opciones) {
  const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', ...opciones });
  if (r.status !== 0) throw new Error(`Falló: ${cmd} ${cmdArgs.join(' ')}`);
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function esperarSalud(base, intentos = 100) {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) return;
    } catch {
      // Aún no escucha.
    }
    await espera(200);
  }
  throw new Error('El servidor no respondió en /api/health');
}

// ── API ─────────────────────────────────────────────────────────────────────

async function api(base, metodo, ruta, token, cuerpo) {
  const r = await fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status}: ${texto}`);
  return texto ? JSON.parse(texto) : null;
}

const PINES = { OP001: '1111', OP002: '1002', SUP001: '2222', HSE001: '3333' };

async function login(base, codigo) {
  return api(base, 'POST', '/api/auth/pin', null, { userId: codigo, pin: PINES[codigo] });
}

/** Estado persistido del *store* de sesión (zustand `persist`, versión 1). */
function sesionPersistida(auth, tema) {
  const profile = auth && tema ? { ...auth.profile, tema } : (auth?.profile ?? null);
  return JSON.stringify({
    state: {
      token: auth?.token ?? null,
      expiraEn: auth?.expiraEn ?? null,
      user: auth?.user ?? null,
      profile,
      sala: auth?.sala ?? null,
      consentAccepted: true,
      pendingConsents: null,
      lastUserCode: auth?.user?.codigo ?? null,
    },
    version: 1,
  });
}

// ── Navegador ───────────────────────────────────────────────────────────────

/**
 * Abre una pestaña nueva en un contexto aislado (localStorage limpio) con la sesión dada.
 * `sesion`: `null` = primer uso (localStorage vacío); `undefined` = P00 ya aceptado, sin sesión.
 */
async function abrir(browser, base, { viewport, sesion, tema }) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(viewport);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(VOZ_SIMULADA);
  if (sesion !== null) {
    const valor = sesionPersistida(sesion, tema);
    await page.evaluateOnNewDocument((v) => {
      if (!sessionStorage.getItem('capturas.sesion')) {
        localStorage.setItem('safemine.session', v);
        sessionStorage.setItem('capturas.sesion', '1');
      }
    }, valor);
  }
  page.on('pageerror', (e) => log(`  error en la página: ${e.message}`));
  await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
  return { ctx, page };
}

async function ir(page, base, ruta) {
  await page.goto(`${base}${ruta}`, { waitUntil: 'networkidle0' });
  await espera(400);
}

async function capturar(page, nombre, fullPage = false) {
  await espera(300);
  await page.screenshot({ path: join(SALIDA, `${nombre}.png`), fullPage });
  generadas.push(`${nombre}.png`);
  log(`  ✓ ${nombre}.png`);
}

function quiere(nombre) {
  return !solo || solo.has(nombre);
}

/** Ejecuta un paso; si falla, lo deja como pendiente de captura manual (sin falsificarlo). */
async function paso(nombre, fn) {
  if (!quiere(nombre)) return;
  log(`${nombre}…`);
  try {
    await fn();
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    pendientes.push({ nombre, motivo });
    log(`  ✗ ${nombre}: ${motivo}`);
  }
}

async function esperarPantalla(page, id, timeout = 8000) {
  await page.waitForSelector(`[data-screen="${id}"]`, { timeout });
}

/** Toca el botón "Toca para hablar" y "dice" `texto`. */
async function presionarHablar(page, texto) {
  await page.evaluate((t) => window.__capturas.decir(t), texto);
  const boton = await page.waitForSelector('.sm-talk', { timeout: 5000 });
  const caja = await boton.boundingBox();
  if (!caja) throw new Error('No se encontró el botón de hablar');
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.up();
}

async function soltarHablar(page) {
  // Segundo toque: el botón puede haberse movido al mostrar la transcripción.
  await page.click('.sm-talk');
}

/** Dicta un reporte completo (≥ 1 s de captura) y espera la pantalla resultante. */
async function dictar(page, texto, { retenerVoz = false } = {}) {
  await page.evaluate((r) => window.__capturas.retenerVoz(r), retenerVoz);
  await presionarHablar(page, texto);
  await espera(1600);
  await soltarHablar(page);
}

async function clicTexto(page, texto) {
  const hecho = await page.evaluate((t) => {
    const b = [...document.querySelectorAll('button')].find(
      (el) => el.textContent?.trim().includes(t) && !el.disabled,
    );
    b?.click();
    return Boolean(b);
  }, texto);
  if (!hecho) throw new Error(`No se encontró el botón "${texto}"`);
}

// ── Principal ───────────────────────────────────────────────────────────────

async function main() {
  mkdirSync(SALIDA, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'safemine-capturas-'));
  const puerto = await freePort();
  const base = `http://127.0.0.1:${puerto}`;
  /** @type {NodeJS.ProcessEnv} */
  const env = {
    ...process.env,
    NODE_ENV: 'development',
    LLM_PROVIDER: 'mock',
    JWT_SECRET: 'capturas-pq1-solo-local',
    HOST: '127.0.0.1',
    PORT: String(puerto),
    SEED_DEMO: '1',
  };
  /** @type {import('node:child_process').ChildProcess | null} */
  let servidor = null;
  /** @type {import('puppeteer-core').Browser | null} */
  let browser = null;
  /** @type {Awaited<ReturnType<typeof startTemporaryCluster>> | null} */
  let postgres = null;

  try {
    if (!sinBuild) {
      log('Compilando (npm run build)…');
      ejecutar('npm', ['run', 'build'], { cwd: RAIZ, env });
    }
    postgres = await startTemporaryCluster();
    // Siempre la base desechable: nunca la DATABASE_URL del entorno ni la del `.env`.
    env['DATABASE_URL'] = postgres.url;
    log(`Base temporal: PostgreSQL en el puerto ${postgres.port}`);
    ejecutar('npx', ['prisma', 'migrate', 'deploy'], { cwd: BACKEND, env });
    ejecutar('npx', ['tsx', 'prisma/seed/index.ts'], { cwd: BACKEND, env });

    log(`Levantando el servidor en ${base} (LLM_PROVIDER=mock)…`);
    const salidaLog = openSync(join(tmp, 'servidor.log'), 'w');
    // Las variables de `env` tienen prioridad sobre las de cualquier `.env` que cargue el servidor.
    servidor = spawn(process.execPath, [join(BACKEND, 'dist', 'server.js')], {
      cwd: tmp,
      env,
      stdio: ['ignore', salidaLog, salidaLog],
    });
    await esperarSalud(base);

    browser = await puppeteer.launch({
      executablePath: CHROMIUM,
      headless: true,
      args: ['--no-sandbox', '--lang=es-PE', '--autoplay-policy=no-user-gesture-required'],
    });

    const op1 = await login(base, 'OP001');
    const op2 = await login(base, 'OP002');
    const sup = await login(base, 'SUP001');
    const hse = await login(base, 'HSE001');

    // ── Supervisor ──
    // Antes que los flujos del operario: así ningún reporte nuevo abre S02 sobre S01 y S03.
    const { reports } = await api(base, 'GET', `/api/rooms/${sup.sala.id}/reports`, sup.token);
    const detalle =
      reports.find((r) => r.severidadFinal === 'rojo' && r.estado !== 'ANULADO') ?? reports[0];

    await paso('S01-movil', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: sup });
      await ir(page, base, '/supervisor');
      await espera(800);
      await capturar(page, 'S01-movil');
      await ctx.close();
    });

    await paso('S03', async () => {
      if (!detalle) throw new Error('No hay reportes en la sala del supervisor');
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: sup });
      await ir(page, base, `/supervisor/reporte/${detalle.id}`);
      await espera(800);
      await capturar(page, 'S03');
      // Página completa: protocolo, acciones y botón "Reconocer" (HU-16, HU-18).
      await capturar(page, 'S03-completo', true);
      await ctx.close();
    });

    await paso('S01-desktop', async () => {
      if (!detalle) throw new Error('No hay reportes en la sala del supervisor');
      const { ctx, page } = await abrir(browser, base, { viewport: DESKTOP, sesion: sup });
      await ir(page, base, `/supervisor/reporte/${detalle.id}`);
      await espera(1200);
      await capturar(page, 'S01-desktop');
      await ctx.close();
    });

    await paso('H01', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: DESKTOP, sesion: hse });
      await ir(page, base, '/hse');
      await espera(1500);
      await capturar(page, 'H01');
      // Página completa: incluye la calidad de la conversación por etapa (HU-26).
      await capturar(page, 'H01-completo', true);
      await ctx.close();
    });

    // ── Operario 📱 ──
    await paso('P00', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: null });
      await ir(page, base, '/bienvenida');
      await capturar(page, 'P00');
      await ctx.close();
    });

    await paso('P01', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: undefined });
      await ir(page, base, '/ingreso');
      await capturar(page, 'P01');
      await ctx.close();
    });

    await paso('P02', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
      await ir(page, base, '/operario');
      await esperarPantalla(page, 'P02');
      await capturar(page, 'P02');
      await ctx.close();
    });

    await paso('P03', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
      await ir(page, base, '/operario');
      await presionarHablar(page, 'hay un cable pelado junto al tablero en la zona 1');
      // La voz simulada entrega una palabra cada 150 ms como resultado parcial.
      await espera(1300);
      await capturar(page, 'P03');
      await page.evaluate(() => window.__capturas.cancelarVoz());
      await soltarHablar(page);
      await ctx.close();
    });

    const semaforos = [
      ['P04-verde', 'el piso está resbaloso en la zona 1 cerca del comedor'],
      ['P04-ambar', 'hay un cable pelado junto al tablero en la zona 1'],
      ['P04-rojo', 'hay olor a gas en la zona 1 cerca de la galería norte'],
    ];
    for (const [nombre, frase] of semaforos) {
      await paso(nombre, async () => {
        const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
        await ir(page, base, '/operario');
        // TTS retenido: el asistente "sigue hablando", así el envío implícito (verde) no ocurre
        // antes de la captura.
        await dictar(page, frase, { retenerVoz: true });
        await esperarPantalla(page, 'P04');
        await espera(800);
        await capturar(page, nombre);
        await ctx.close();
      });
    }

    await paso('P04b', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
      await ir(page, base, '/operario');
      await dictar(page, 'se ve un cable pelado colgando del techo', { retenerVoz: true });
      await esperarPantalla(page, 'P04b');
      await espera(500);
      await capturar(page, 'P04b');
      await ctx.close();
    });

    await paso('P05', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
      await ir(page, base, '/operario');
      await dictar(page, 'hay un derrame de aceite en la zona 1 junto al taller', {
        retenerVoz: true,
      });
      await esperarPantalla(page, 'P04');
      await espera(500);
      await clicTexto(page, 'Enviar');
      await esperarPantalla(page, 'P05');
      await espera(800);
      await capturar(page, 'P05');
      await ctx.close();
    });

    await paso('P06', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
      await ir(page, base, '/operario');
      // Emergencia por voz: "emergencia" es un comando local (sin confirmación, HU-07).
      await dictar(page, 'emergencia', { retenerVoz: true });
      await page.waitForFunction(() => location.pathname === '/operario/emergencia', {
        timeout: 8000,
      });
      await espera(1500);
      await capturar(page, 'P06');
      await ctx.close();
    });

    await paso('P07', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op2 });
      await ir(page, base, '/operario/reportes');
      await capturar(page, 'P07');
      await ctx.close();
    });

    await paso('P08', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1 });
      await ir(page, base, '/operario/ayuda');
      await capturar(page, 'P08');
      await ctx.close();
    });

    await paso('P09', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op2 });
      await ir(page, base, '/perfil');
      await capturar(page, 'P09');
      await ctx.close();
    });

    // ── Temas (HU-24) sobre P02 ──
    for (const tema of ['oscuro', 'claro', 'sol']) {
      await paso(`temas-${tema}`, async () => {
        const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: op1, tema });
        await ir(page, base, '/operario');
        await esperarPantalla(page, 'P02');
        await capturar(page, `temas-${tema}`);
        await ctx.close();
      });
    }

    // S02 al final: crea un reporte rojo nuevo que dispara el overlay en tiempo real.
    await paso('S02', async () => {
      const { ctx, page } = await abrir(browser, base, { viewport: CELULAR, sesion: sup });
      await ir(page, base, '/supervisor');
      await espera(1000);
      const draft = await api(base, 'POST', '/api/reports/draft', op1.token, {
        clientId: `capturas-s02-${Date.now()}`,
        texto: 'hay humo saliendo del tablero eléctrico en la zona 1, nivel 2',
      });
      await api(base, 'POST', `/api/reports/${draft.report.id}/confirm`, op1.token, {});
      await page.waitForSelector('[role="alertdialog"], [aria-modal="true"]', { timeout: 8000 });
      await espera(800);
      await capturar(page, 'S02');
      await ctx.close();
    });
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    if (servidor?.pid && servidor.exitCode === null) {
      log(`Deteniendo el servidor (PID ${servidor.pid})…`);
      const cerrado = new Promise((ok) => servidor?.once('exit', ok));
      process.kill(servidor.pid, 'SIGTERM');
      await Promise.race([cerrado, espera(5000)]);
      if (servidor.exitCode === null) process.kill(servidor.pid, 'SIGKILL');
    }
    postgres?.stop();
    rmSync(tmp, { recursive: true, force: true });
    log('Base temporal borrada.');
  }

  log(`Generadas (${generadas.length}): ${generadas.join(', ')}`);
  if (pendientes.length > 0) {
    log(`Pendientes de captura manual (${pendientes.length}):`);
    for (const p of pendientes) log(`  - ${p.nombre}: ${p.motivo}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
