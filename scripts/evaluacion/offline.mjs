// @ts-check
/* global indexedDB, document, location -- se usan dentro del navegador */
/**
 * RNF-06 / HU-10 de extremo a extremo: PWA compilada en Chromium, reporte sin señal y llegada al
 * servidor (al supervisor, por Socket.IO) ≤ 10 s después de recuperar la señal.
 *
 * La red se corta en un intermediario TCP local entre el navegador y el servidor, así tampoco el
 * *service worker* puede salir. Tres tipos de corte:
 * - `avion`: además `navigator.onLine = false` (modo avión; hay evento `online` al volver).
 * - `sin-evento`: el navegador cree que tiene red, pero nada llega (WiFi sin salida).
 * - `agujero`: las conexiones se aceptan y nunca responden (señal muy débil).
 *
 * Uso: `npm run eval:offline -- [--sin-build]`
 */
import { connect, createServer } from 'node:net';
import {
  api,
  carga1min,
  compilar,
  entrar,
  espera,
  guardar,
  levantarEntorno,
  registro,
  resumen,
} from './lib/entorno.mjs';
import { abrirNavegador, dictar, nuevaPagina, pantalla, tocarBoton } from './lib/navegador.mjs';
import { conectar } from './lib/sockets.mjs';

const log = registro('offline');
const LIMITE_MS = 10_000;

async function intermediario(puertoDestino) {
  let modo = 'ok';
  const conexiones = new Set();
  const servidor = createServer((cliente) => {
    cliente.on('error', () => cliente.destroy());
    if (modo === 'cortado') return void cliente.destroy();
    const par = { cliente, destino: null };
    conexiones.add(par);
    cliente.on('close', () => {
      par.destino?.destroy();
      conexiones.delete(par);
    });
    if (modo === 'agujero') return void cliente.on('data', () => {});
    const destino = connect(puertoDestino, '127.0.0.1');
    par.destino = destino;
    destino.on('error', () => cliente.destroy());
    destino.on('close', () => cliente.destroy());
    cliente.on('data', (datos) => {
      if (modo === 'ok') destino.write(datos);
    });
    destino.on('data', (datos) => {
      if (modo === 'ok') cliente.write(datos);
    });
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', () => ok(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (servidor.address());
  const cortarTodo = () => {
    for (const par of conexiones) par.cliente.destroy();
  };
  return {
    base: `http://127.0.0.1:${port}`,
    poner(nuevo) {
      // Al cortar o al recuperar se descartan las conexiones viejas; en el agujero quedan colgadas.
      if (nuevo !== 'agujero') cortarTodo();
      modo = nuevo;
    },
    cerrar() {
      cortarTodo();
      servidor.close();
    },
  };
}

/** Cuántos elementos hay en la cola de IndexedDB. */
const enCola = (page) =>
  page.evaluate(
    () =>
      new Promise((ok) => {
        const abrir = indexedDB.open('safemine-offline');
        abrir.onsuccess = () => {
          const base = abrir.result;
          if (!base.objectStoreNames.contains('cola')) return ok(0);
          const cuenta = base.transaction('cola').objectStore('cola').count();
          cuenta.onsuccess = () => ok(cuenta.result);
        };
        abrir.onerror = () => ok(-1);
      }),
  );

const estado = (page) =>
  page.evaluate(() => ({
    ruta: location.pathname,
    enLinea: navigator.onLine,
    pantalla: document.querySelector('[data-screen]')?.getAttribute('data-screen') ?? null,
    pendiente: Boolean(
      document.querySelector('[data-testid="pending-tag"], [data-testid="pending-reports"]'),
    ),
  }));

compilar();
const entorno = await levantarEntorno();
const red = await intermediario(entorno.puerto);
let browser;
try {
  const cargaAntes = carga1min();
  const operario = await entrar(entorno.base, 'OP001');
  const supervisor = await entrar(entorno.base, 'SUP001');
  // El supervisor escucha directo al servidor (sin pasar por la red cortada).
  const socket = await conectar(entorno.base, supervisor);
  /** @type {{ t: number, evento: string, texto: string }[]} */
  const alertas = [];
  for (const evento of ['report:new', 'alert:emergency']) {
    socket.on(evento, (d) =>
      alertas.push({ t: performance.now(), evento, texto: d.report.transcripcion ?? '' }),
    );
  }
  browser = await abrirNavegador();

  async function preparar() {
    red.poner('ok');
    const contexto = await browser.createBrowserContext();
    const page = await nuevaPagina(contexto, operario);
    await page.goto(`${red.base}/operario`, { waitUntil: 'networkidle0' });
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload({ waitUntil: 'networkidle0' });
    await pantalla(page, 'P02');
    return { contexto, page };
  }

  const esperarAlerta = async (texto, limiteMs) => {
    const fin = performance.now() + limiteMs;
    for (;;) {
      const alerta = alertas.find((a) => a.texto.includes(texto));
      if (alerta || performance.now() > fin) return alerta ?? null;
      await espera(20);
    }
  };

  const copias = async (texto) => {
    const { reports } = await api(
      entorno.base,
      'GET',
      `/api/rooms/${supervisor.sala.id}/reports`,
      supervisor.token,
    );
    return reports.filter((r) => (r.transcripcion ?? '').includes(texto)).length;
  };

  let numero = 0;
  async function escenario({ tipo, emergencia = false, cortadoS }) {
    numero++;
    const { contexto, page: primera } = await preparar();
    let page = primera;
    const marca = `punto ${100 + numero}`;
    const frase = emergencia
      ? `emergencia, hay un herido en la zona 1, ${marca}`
      : `hay un cable pelado junto al tablero en la zona 1, ${marca}`;
    const r = { numero, tipo, emergencia, cortadoS };
    red.poner('cortado');
    if (tipo === 'avion') {
      await page.setOfflineMode(true);
      // Cerrar la app y volver a abrirla sin señal: la sirve el service worker (HU-10, c. 1).
      await page.close();
      page = await nuevaPagina(contexto, operario);
      await page.setOfflineMode(true);
      const t0 = performance.now();
      await page.goto(`${red.base}/operario`, { waitUntil: 'load' });
      await pantalla(page, 'P02');
      r.abreSinRedMs = Math.round(performance.now() - t0);
    }
    await dictar(page, frase);
    await pantalla(page, emergencia ? 'P06' : 'P04');
    await espera(500);
    r.colaTrasDictar = await enCola(page);
    r.marcaPendiente = (await estado(page)).pendiente;
    if (!emergencia) await tocarBoton(page, 'Listo');
    if (tipo === 'avion' && !emergencia) {
      // Con el reporte en cola, recargar sin señal no debe perderlo.
      await page.reload({ waitUntil: 'load' });
      await pantalla(page, 'P02');
      r.colaTrasRecargar = await enCola(page);
    }
    await espera(cortadoS * 1000);
    const llegoDurante = alertas.some((a) => a.texto.includes(marca));
    const t0 = performance.now();
    red.poner('ok');
    if (tipo === 'avion') await page.setOfflineMode(false);
    const alerta = await esperarAlerta(marca, 60_000);
    r.llegoDuranteElCorte = llegoDurante;
    r.llegadaTrasReconectarMs = alerta ? Math.round(alerta.t - t0) : null;
    r.evento = alerta?.evento ?? null;
    await espera(1500);
    r.colaFinal = await enCola(page);
    r.copiasEnServidor = await copias(marca);
    // `colaTrasDictar` se informa aparte: indica si quedó guardado en el celular (IndexedDB).
    r.cumple =
      !llegoDurante &&
      r.llegadaTrasReconectarMs !== null &&
      r.llegadaTrasReconectarMs <= LIMITE_MS &&
      r.copiasEnServidor === 1;
    log(JSON.stringify(r));
    await contexto.close();
    return r;
  }

  const resultados = [];
  for (const cortadoS of [2, 5, 8, 13, 21]) {
    resultados.push(await escenario({ tipo: 'avion', cortadoS }));
  }
  for (const cortadoS of [3, 12, 20, 33, 47]) {
    resultados.push(await escenario({ tipo: 'sin-evento', cortadoS }));
  }
  resultados.push(await escenario({ tipo: 'avion', emergencia: true, cortadoS: 10 }));
  resultados.push(await escenario({ tipo: 'sin-evento', emergencia: true, cortadoS: 10 }));

  // Emergencia sin señal: ¿sobrevive si el operario sale de P06 o cierra la app?
  async function emergenciaSinSenal(accion) {
    const { contexto, page } = await preparar();
    const marca = `galería ${accion}`;
    red.poner('cortado');
    await page.setOfflineMode(true);
    await dictar(page, `emergencia, hay un herido en la zona 1, ${marca}`);
    await page.waitForSelector('[data-screen="P06"][data-phase="sin_conexion"]');
    const cola = await enCola(page);
    if (accion === 'volver') {
      if (!(await tocarBoton(page, 'Volver al inicio'))) throw new Error('P06 sin "Volver"');
      await pantalla(page, 'P02');
      red.poner('ok');
      await page.setOfflineMode(false);
    } else {
      await page.close();
      red.poner('ok');
      const otra = await nuevaPagina(contexto, operario);
      await otra.goto(`${red.base}/operario`, { waitUntil: 'networkidle0' });
    }
    const alerta = await esperarAlerta(marca, 30_000);
    const r = { accion, colaTrasDictar: cola, llegoAlServidor: alerta !== null };
    log(`emergencia sin señal y "${accion}": ${JSON.stringify(r)}`);
    await contexto.close();
    return r;
  }
  const persistencia = [await emergenciaSinSenal('volver'), await emergenciaSinSenal('cerrar')];

  // Señal muy débil: las peticiones quedan colgadas.
  async function agujero(emergencia) {
    const { contexto, page } = await preparar();
    const marca = emergencia ? 'sector colgado dos' : 'sector colgado uno';
    red.poner('agujero');
    await dictar(
      page,
      emergencia
        ? `emergencia, hay un herido en la zona 1, ${marca}`
        : `hay un cable pelado junto al tablero en la zona 1, ${marca}`,
    );
    const t0 = performance.now();
    const observado = [];
    for (const segundo of [10, 30, 60, 120]) {
      await espera(t0 + segundo * 1000 - performance.now());
      const e = await estado(page);
      const textoVisible = await page.evaluate(() =>
        document.body.innerText.replace(/\s+/g, ' ').slice(0, 220),
      );
      observado.push({ segundo, ...e, cola: await enCola(page), textoVisible });
      log(`agujero ${segundo} s: ${JSON.stringify(observado.at(-1))}`);
    }
    // El operario cierra la app antes de que vuelva la señal: ¿quedó guardado el reporte?
    await page.close();
    red.poner('ok');
    const otra = await nuevaPagina(contexto, operario);
    await otra.goto(`${red.base}/operario`, { waitUntil: 'networkidle0' });
    const alerta = await esperarAlerta(marca, 20_000);
    const r = {
      emergencia,
      observado,
      colaAlReabrir: await enCola(otra),
      llegoAlServidorTrasReabrir: alerta !== null,
    };
    log(`agujero: llegó tras reabrir = ${r.llegoAlServidorTrasReabrir}`);
    await contexto.close();
    return r;
  }
  const colgados = [await agujero(false), await agujero(true)];

  const tiempos = (tipo) =>
    resumen(
      resultados
        .filter((r) => r.tipo === tipo && r.llegadaTrasReconectarMs !== null)
        .map((r) => r.llegadaTrasReconectarMs),
    );
  const datos = {
    proveedor: 'mock',
    cargaSistema: { antes: cargaAntes, despues: carga1min() },
    limiteMs: LIMITE_MS,
    cumplen: resultados.filter((r) => r.cumple).length,
    total: resultados.length,
    llegadaMs: { avion: tiempos('avion'), sinEvento: tiempos('sin-evento') },
    escenarios: resultados,
    persistenciaDeLaEmergencia: persistencia,
    senalMuyDebil: colgados,
  };
  console.table(datos.llegadaMs);
  log(`${datos.cumplen}/${datos.total} escenarios cumplen`);
  socket.disconnect();
  await guardar('rnf06-offline', datos);
} finally {
  await browser?.close();
  red.cerrar();
  await entorno.detener();
}
