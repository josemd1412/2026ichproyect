// @ts-check
/**
 * RNF-05 con el modelo local real (Ollama, `qwen2.5:3b`): `POST /api/reports/draft` en caliente con
 * `LLM_TIMEOUT_MS=30000`, y qué parte habría caído a las reglas con 8 s (por defecto) y 15 s (demo).
 *
 * El límite del backend es **por llamada** al modelo (con 1 reintento si el JSON no cumple el
 * esquema). Un intermediario local cronometra cada `POST /api/chat`, así el cálculo es exacto.
 * Al final lanza una ráfaga de reportes simultáneos (Ollama los atiende en cola).
 *
 * Requiere Ollama encendido con el modelo descargado.
 * Uso: `npm run eval:ollama -- [--n 15] [--rafaga 5] [--sin-build]`
 */
import { createServer, request } from 'node:http';
import {
  carga1min,
  compilar,
  entrar,
  guardar,
  levantarEntorno,
  opcion,
  pedir,
  registro,
  resumen,
} from './lib/entorno.mjs';

const log = registro('ollama');
const N = Number(opcion('n', '15'));
const RAFAGA = Number(opcion('rafaga', '5'));
const MODELO = opcion('modelo', 'qwen2.5:3b');
const OLLAMA = new URL(opcion('url', 'http://localhost:11434'));
const LIMITE_MS = 30_000;
const FRASES = [
  'hay un derrame de aceite en la zona 1 junto al taller',
  'hay un cable pelado junto al tablero en la zona 1',
  'el piso está resbaloso en la zona 1 cerca del comedor',
  'hay olor a gas en la zona 1 cerca de la galería norte',
  'la baranda de la escalera en la zona 1 está suelta',
  'un compañero está sin casco en la rampa de la zona 1',
  'se desprendió una roca del techo en la zona 2 y casi le cae a mi compañero',
  'el scoop está botando petróleo en la galería de la zona 3',
  'sale humo del tablero de la chancadora en la zona 2',
  'el andamio de la zona 3 no tiene rodapié',
  'hay mucho polvo en el crucero y la ventilación no jala',
  'el volquete pasó corriendo por la rampa de la zona 1',
  'falta la guarda de la faja transportadora en la zona 2',
  'hay agua empozada junto al tablero eléctrico en la zona 3',
  'se cayó una herramienta desde la plataforma en la zona 1',
];

const listado = await (await fetch(new URL('/api/tags', OLLAMA))).json();
if (!listado.models?.some((m) => m.name === MODELO)) {
  throw new Error(`Ollama no tiene el modelo ${MODELO}`);
}
const cargados = (await (await fetch(new URL('/api/ps', OLLAMA))).json()).models ?? [];

/** @type {number[]} duración de cada `POST /api/chat` (ms) */
const llamadas = [];
const intermediario = createServer((req, res) => {
  const t0 = performance.now();
  const salida = request(
    {
      hostname: OLLAMA.hostname,
      port: OLLAMA.port,
      path: req.url,
      method: req.method,
      headers: req.headers,
    },
    (respuesta) => {
      res.writeHead(respuesta.statusCode ?? 502, respuesta.headers);
      respuesta.pipe(res);
    },
  );
  salida.on('error', () => res.destroy());
  // `close` se dispara al terminar o cuando el backend aborta por tiempo: ambas cuentan.
  res.on('close', () => {
    salida.destroy();
    if (req.url === '/api/chat') llamadas.push(performance.now() - t0);
  });
  req.pipe(salida);
});
await new Promise((ok) => intermediario.listen(0, '127.0.0.1', () => ok(undefined)));
const puerto = /** @type {import('node:net').AddressInfo} */ (intermediario.address()).port;

compilar();
const entorno = await levantarEntorno({
  env: {
    LLM_PROVIDER: 'ollama',
    LLM_MODEL: MODELO,
    LLM_TIMEOUT_MS: String(LIMITE_MS),
    OLLAMA_URL: `http://127.0.0.1:${puerto}`,
  },
});
try {
  const { base } = entorno;
  const cargaAntes = carga1min();
  const operario = await entrar(base, 'OP001');
  const draft = (texto, id) =>
    pedir(base, 'POST', '/api/reports/draft', operario.token, {
      texto,
      clientId: id,
      zonaActual: operario.sala.zonaId,
    });

  log('Calentando el modelo (no cuenta)…');
  const primera = await draft('hay un charco de agua en la zona 1', 'eval-ollama-calentamiento');
  log(`  primera llamada: ${Math.round(primera.ms)} ms`);

  const muestras = [];
  for (let i = 0; i < N; i++) {
    llamadas.length = 0;
    const texto = FRASES[i % FRASES.length];
    const r = await draft(texto, `eval-ollama-${i}`);
    if (!r.ok) throw new Error(`draft → ${r.status}`);
    const muestra = {
      texto,
      totalMs: Math.round(r.ms),
      llamadasLlmMs: llamadas.map(Math.round),
      provisional: r.datos.provisional,
      tipo: r.datos.triage.tipo,
      severidad: r.datos.triage.severidad,
      cargaSistema: carga1min(),
    };
    muestras.push(muestra);
    log(
      `  ${i + 1}/${N}: ${muestra.totalMs} ms, ${muestra.llamadasLlmMs.length} llamada(s)` +
        `${muestra.provisional ? ', provisional' : ''}`,
    );
  }

  // Cae a las reglas con un límite T si alguna llamada lo supera o si ya cayó con 30 s.
  const caida = (limite) => {
    const k = muestras.filter(
      (m) => m.provisional || m.llamadasLlmMs.some((ms) => ms > limite),
    ).length;
    return {
      reportes: k,
      de: muestras.length,
      porcentaje: Math.round((k / muestras.length) * 100),
    };
  };

  log(`Ráfaga de ${RAFAGA} reportes simultáneos…`);
  const rafaga = await Promise.all(
    FRASES.slice(0, RAFAGA).map(async (texto, i) => {
      const r = await draft(texto, `eval-ollama-rafaga-${i}`);
      return { totalMs: Math.round(r.ms), ok: r.ok, provisional: r.datos?.provisional ?? null };
    }),
  );

  const datos = {
    proveedor: 'ollama',
    modelo: MODELO,
    versionOllama: (await (await fetch(new URL('/api/version', OLLAMA))).json()).version,
    limitePorLlamadaMs: LIMITE_MS,
    cargaSistema: { antes: cargaAntes, despues: carga1min() },
    modeloYaCargado: cargados.length > 0,
    primeraLlamadaMs: Math.round(primera.ms),
    draftMs: resumen(muestras.map((m) => m.totalMs)),
    sobre4s: muestras.filter((m) => m.totalMs > 4000).length,
    caidaAReglas: { con8s: caida(8000), con15s: caida(15000) },
    provisionalesObservados: muestras.filter((m) => m.provisional).length,
    reintentos: muestras.filter((m) => m.llamadasLlmMs.length > 1).length,
    muestras,
    rafagaSimultanea: rafaga,
  };
  console.table({ 'draft (ollama)': datos.draftMs });
  console.log(datos.caidaAReglas, rafaga);
  await guardar('rnf05-latencia-ollama', datos);
} finally {
  await entorno.detener();
  intermediario.close();
  intermediario.closeAllConnections();
}
