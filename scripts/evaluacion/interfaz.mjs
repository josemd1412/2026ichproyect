// @ts-check
/* global window, document, MutationObserver -- se usan dentro del navegador */
/**
 * RNF-05, parte del celular, con `puppeteer-core` y la voz simulada (mock, red local):
 * - toque del botón → pantalla "Escuchando" (retroalimentación local ≤ 300 ms);
 * - segundo toque → primera llamada a `speechSynthesis.speak` (*backchannel* ≤ 700 ms);
 * - segundo toque → semáforo P04 en pantalla (≤ 4 s).
 *
 * **No** incluye lo que tarda un reconocedor real en entregar el texto final ni el motor de voz en
 * empezar a sonar: eso solo se mide en un celular. Los tiempos se cuentan desde el `pointerdown`.
 *
 * Uso: `npm run eval:interfaz -- [--n 30] [--sin-build]`
 */
import {
  carga1min,
  compilar,
  entrar,
  espera,
  guardar,
  levantarEntorno,
  opcion,
  resumen,
} from './lib/entorno.mjs';
import { abrirNavegador, nuevaPagina, pantalla } from './lib/navegador.mjs';

const N = Number(opcion('n', '30'));

compilar();
const entorno = await levantarEntorno();
let browser;
try {
  const cargaAntes = carga1min();
  const operario = await entrar(entorno.base, 'OP001');
  browser = await abrirNavegador();
  const contexto = await browser.createBrowserContext();
  const page = await nuevaPagina(contexto, operario);
  await page.evaluateOnNewDocument(() => {
    const marcas = { toques: [], voz: [], pantallas: {} };
    window.__marcas = marcas;
    window.addEventListener('pointerdown', () => marcas.toques.push(performance.now()), true);
    const original = window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak = (u) => {
      marcas.voz.push({ t: performance.now(), texto: u.text });
      original(u);
    };
    new MutationObserver(() => {
      for (const id of ['P03', 'P04']) {
        if (!(id in marcas.pantallas) && document.querySelector(`[data-screen="${id}"]`)) {
          marcas.pantallas[id] = performance.now();
        }
      }
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });

  const escuchando = [];
  const primeraVoz = [];
  const semaforo = [];
  const frases = new Set();
  for (let i = 0; i < N; i++) {
    await page.goto(`${entorno.base}/operario`, { waitUntil: 'networkidle0' });
    await pantalla(page, 'P02');
    await page.evaluate(
      (t) => window.__capturas.decir(t),
      `hay un cable pelado junto al tablero ${i} en la zona 1`,
    );
    await page.click('.sm-talk');
    await espera(1600);
    await page.click('.sm-talk');
    await pantalla(page, 'P04');
    await espera(200);
    const m = await page.evaluate(() => window.__marcas);
    const [inicio, fin] = m.toques;
    const voz = m.voz.find((v) => v.t >= fin);
    escuchando.push(m.pantallas.P03 - inicio);
    semaforo.push(m.pantallas.P04 - fin);
    if (voz) {
      primeraVoz.push(voz.t - fin);
      frases.add(voz.texto);
    }
  }

  const datos = {
    proveedor: 'mock',
    cargaSistema: { antes: cargaAntes, despues: carga1min() },
    toqueAEscuchandoMs: resumen(escuchando),
    sueltaAPrimeraVozMs: resumen(primeraVoz),
    sueltaASemaforoMs: resumen(semaforo),
    primerasFrases: [...frases],
  };
  console.table({
    'toque → Escuchando': datos.toqueAEscuchandoMs,
    'toque final → speak()': datos.sueltaAPrimeraVozMs,
    'toque final → P04': datos.sueltaASemaforoMs,
  });
  console.log(datos.primerasFrases);
  await guardar('rnf05-interfaz', datos);
} finally {
  await browser?.close();
  await entorno.detener();
}
