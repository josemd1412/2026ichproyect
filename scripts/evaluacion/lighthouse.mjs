// @ts-check
/* global document -- se usa dentro del navegador */
/**
 * RNF-13: Lighthouse (celular y desktop) sobre el *build* servido por el backend, instalabilidad
 * según Chromium y ausencia de desborde horizontal a 360, 430 y 1280 px.
 *
 * Las pantallas con sesión se auditan inyectando `localStorage` en el mismo Chromium al que se
 * conecta Lighthouse (`--port` y `--disable-storage-reset`). Antes de cada pasada se borran el
 * *service worker* y las cachés, para medir una primera visita.
 *
 * Lighthouse 12 se ejecuta con `npx` (la primera vez lo descarga).
 * Uso: `npm run eval:lighthouse -- [--pasadas 3] [--sin-build]`
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  api,
  carga1min,
  compilar,
  entrar,
  espera,
  guardar,
  levantarEntorno,
  opcion,
  percentil,
  registro,
  sesionPersistida,
} from './lib/entorno.mjs';
import { CHROMIUM, abrirNavegador } from './lib/navegador.mjs';

const log = registro('lighthouse');
const PASADAS = Number(opcion('pasadas', '3'));
const LIGHTHOUSE = 'lighthouse@12.8.2';

compilar();
const entorno = await levantarEntorno();
const tmp = mkdtempSync(join(tmpdir(), 'safemine-lh-'));
let browser;
try {
  const { base } = entorno;
  const cargaAntes = carga1min();
  const operario = await entrar(base, 'OP001');
  const supervisor = await entrar(base, 'SUP001');
  const hse = await entrar(base, 'HSE001');
  const { reports } = await api(
    base,
    'GET',
    `/api/rooms/${supervisor.sala.id}/reports`,
    supervisor.token,
  );
  const detalle = `/supervisor/reporte/${reports[0].id}`;

  browser = await abrirNavegador();
  const puerto = new URL(browser.wsEndpoint()).port;
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();

  /** Deja el navegador como una primera visita, con la sesión indicada (`null`: primer uso). */
  async function preparar(sesion) {
    await page.goto('about:blank');
    await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' });
    await cdp.send('Network.clearBrowserCache');
    // El manifest no registra el service worker: sirve para escribir en el origen.
    await page.goto(`${base}/manifest.webmanifest`);
    if (sesion !== null) {
      await page.evaluate((v) => localStorage.setItem('safemine.session', v), sesion);
    }
    await page.goto('about:blank');
  }

  const sinSesion = sesionPersistida(undefined);
  const casos = [
    { id: 'P00', ruta: '/bienvenida', sesion: null, forma: 'celular' },
    { id: 'P01', ruta: '/ingreso', sesion: sinSesion, forma: 'celular' },
    { id: 'P02', ruta: '/operario', sesion: sesionPersistida(operario), forma: 'celular' },
    { id: 'S01', ruta: '/supervisor', sesion: sesionPersistida(supervisor), forma: 'celular' },
    { id: 'P01', ruta: '/ingreso', sesion: sinSesion, forma: 'desktop' },
    { id: 'S01', ruta: '/supervisor', sesion: sesionPersistida(supervisor), forma: 'desktop' },
    { id: 'H01', ruta: '/hse', sesion: sesionPersistida(hse), forma: 'desktop' },
  ];

  function lighthouse(url, forma, salida) {
    const args = [
      '-y',
      LIGHTHOUSE,
      url,
      `--port=${puerto}`,
      '--disable-storage-reset',
      '--only-categories=performance,accessibility,best-practices',
      forma === 'desktop' ? '--preset=desktop' : '--form-factor=mobile',
      '--output=json',
      `--output-path=${salida}`,
      '--quiet',
    ];
    return new Promise((ok, mal) => {
      const proceso = spawn('npx', args, {
        cwd: tmp,
        env: { ...process.env, CHROME_PATH: CHROMIUM },
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let errores = '';
      proceso.stderr.on('data', (d) => (errores += d));
      proceso.on('exit', (codigo) =>
        codigo === 0 ? ok(undefined) : mal(new Error(errores.slice(-800))),
      );
    });
  }

  const resultados = [];
  for (const caso of casos) {
    const pasadas = [];
    for (let i = 0; i < PASADAS; i++) {
      await preparar(caso.sesion);
      const salida = join(tmp, `${caso.id}-${caso.forma}-${i}.json`);
      await lighthouse(`${base}${caso.ruta}`, caso.forma, salida);
      const lhr = JSON.parse(readFileSync(salida, 'utf8'));
      const puntos = (c) => Math.round(lhr.categories[c].score * 100);
      const ms = (a) => Math.round(lhr.audits[a].numericValue);
      const fallan = (c) =>
        lhr.categories[c].auditRefs
          .filter((ref) => ref.weight > 0 && (lhr.audits[ref.id].score ?? 1) < 1)
          .map((ref) => ref.id);
      pasadas.push({
        version: lhr.lighthouseVersion,
        urlFinal: new URL(lhr.finalDisplayedUrl).pathname,
        rendimiento: puntos('performance'),
        accesibilidad: puntos('accessibility'),
        buenasPracticas: puntos('best-practices'),
        fcpMs: ms('first-contentful-paint'),
        lcpMs: ms('largest-contentful-paint'),
        tbtMs: ms('total-blocking-time'),
        cls: Math.round(lhr.audits['cumulative-layout-shift'].numericValue * 1000) / 1000,
        fallanAccesibilidad: fallan('accessibility'),
        fallanBuenasPracticas: fallan('best-practices'),
        avisos: lhr.runWarnings,
      });
    }
    const mediana = (k) =>
      percentil(
        pasadas.map((p) => p[k]),
        50,
      );
    const fila = {
      pantalla: caso.id,
      forma: caso.forma,
      urlFinal: [...new Set(pasadas.map((p) => p.urlFinal))].join(', '),
      rendimiento: mediana('rendimiento'),
      accesibilidad: mediana('accesibilidad'),
      buenasPracticas: mediana('buenasPracticas'),
      fcpMs: mediana('fcpMs'),
      lcpMs: mediana('lcpMs'),
      tbtMs: mediana('tbtMs'),
      cls: mediana('cls'),
    };
    log(JSON.stringify(fila));
    resultados.push({ ...fila, pasadas });
  }

  // ── Instalable (criterios de Chromium) ──
  await preparar(sinSesion);
  await page.goto(`${base}/ingreso`, { waitUntil: 'networkidle0' });
  await espera(2000);
  const manifiesto = await cdp.send('Page.getAppManifest');
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  const instalable = {
    manifiesto: manifiesto.url,
    erroresDeManifiesto: manifiesto.errors,
    erroresDeInstalacion: installabilityErrors,
    serviceWorkerActivo: await page.evaluate(() =>
      globalThis.navigator.serviceWorker.ready.then((r) => Boolean(r.active)),
    ),
  };
  log(`instalable: ${JSON.stringify(instalable)}`);

  // ── Anchos ──
  const pantallas = [
    { id: 'P00', ruta: '/bienvenida', sesion: null, anchos: [360, 430] },
    { id: 'P01', ruta: '/ingreso', sesion: sinSesion, anchos: [360, 430, 1280] },
    { id: 'P02', ruta: '/operario', sesion: sesionPersistida(operario), anchos: [360, 430] },
    {
      id: 'P07',
      ruta: '/operario/reportes',
      sesion: sesionPersistida(operario),
      anchos: [360, 430],
    },
    { id: 'P08', ruta: '/operario/ayuda', sesion: sesionPersistida(operario), anchos: [360, 430] },
    { id: 'P09', ruta: '/perfil', sesion: sesionPersistida(operario), anchos: [360, 430] },
    {
      id: 'S01',
      ruta: '/supervisor',
      sesion: sesionPersistida(supervisor),
      anchos: [360, 430, 1280],
    },
    { id: 'S03', ruta: detalle, sesion: sesionPersistida(supervisor), anchos: [360, 430, 1280] },
    { id: 'H01', ruta: '/hse', sesion: sesionPersistida(hse), anchos: [1280] },
  ];
  const anchos = [];
  for (const p of pantallas) {
    for (const ancho of p.anchos) {
      await preparar(p.sesion);
      await page.setViewport({ width: ancho, height: 800, isMobile: ancho < 1000 });
      await page.goto(`${base}${p.ruta}`, { waitUntil: 'networkidle0' });
      await espera(700);
      const medida = await page.evaluate(() => document.documentElement.scrollWidth);
      anchos.push({ pantalla: p.id, ancho, anchoDelContenido: medida, desborda: medida > ancho });
    }
  }
  const desbordes = anchos.filter((a) => a.desborda);
  log(`anchos: ${anchos.length} combinaciones, ${desbordes.length} con desborde`);
  for (const d of desbordes) log(`  ${JSON.stringify(d)}`);

  await guardar('rnf13-lighthouse', {
    lighthouse: LIGHTHOUSE,
    chromium: await browser.version(),
    cargaSistema: { antes: cargaAntes, despues: carga1min() },
    pasadasPorCaso: PASADAS,
    resultados,
    instalable,
    anchos,
  });
} finally {
  await browser?.close();
  await entorno.detener();
  rmSync(tmp, { recursive: true, force: true });
}
