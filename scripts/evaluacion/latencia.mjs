// @ts-check
/**
 * RNF-05, parte del servidor, con `LLM_PROVIDER=mock` (coste propio de la app, sin modelo):
 * - `POST /api/reports/draft` (severidad lista en la respuesta).
 * - Alerta al supervisor: `POST …/confirm` → `report:new` por Socket.IO.
 * - Emergencia: `POST /api/reports/emergency` → `alert:emergency`.
 *
 * Uso: `npm run eval:latencia -- [--n 200] [--emergencias 50] [--sin-build]`
 */
import {
  api,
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
import { conectar, llegada } from './lib/sockets.mjs';

const log = registro('latencia');
const N = Number(opcion('n', '200'));
const EMERGENCIAS = Number(opcion('emergencias', '50'));
const CALENTAMIENTO = 10;
const FRASES = [
  'hay un derrame de aceite en la zona 1 junto al taller',
  'hay un cable pelado junto al tablero en la zona 1',
  'el piso está resbaloso en la zona 1 cerca del comedor',
  'hay olor a gas en la zona 1 cerca de la galería norte',
  'la baranda de la escalera en la zona 1 está suelta',
  'un compañero está sin casco en la rampa de la zona 1',
];

compilar();
const entorno = await levantarEntorno();
try {
  const { base } = entorno;
  const cargaAntes = carga1min();
  const operario = await entrar(base, 'OP001');
  const supervisor = await entrar(base, 'SUP001');
  const socket = await conectar(base, supervisor);

  const draft = [];
  const confirmar = [];
  const alerta = [];
  let errores = 0;
  let provisionales = 0;
  for (let i = 0; i < N + CALENTAMIENTO; i++) {
    const medir = i >= CALENTAMIENTO;
    const r = await pedir(base, 'POST', '/api/reports/draft', operario.token, {
      texto: FRASES[i % FRASES.length],
      clientId: `eval-latencia-${i}`,
      zonaActual: operario.sala.zonaId,
    });
    if (!r.ok) {
      errores++;
      continue;
    }
    if (medir) draft.push(r.ms);
    if (r.datos.provisional) provisionales++;
    const id = r.datos.report.id;
    const aviso = llegada(socket, 'report:new', (d) => d.report.id === id, 10_000);
    const t0 = performance.now();
    const c = await pedir(base, 'POST', `/api/reports/${id}/confirm`, operario.token, {});
    const t1 = await aviso;
    if (!c.ok || t1 === null) {
      errores++;
      continue;
    }
    if (medir) {
      confirmar.push(c.ms);
      alerta.push(t1 - t0);
    }
    // Acuse inmediato: evita el escalamiento de 30 s de las alertas rojas.
    await api(base, 'POST', `/api/reports/${id}/ack`, supervisor.token, {});
  }

  const emergencia = [];
  for (let i = 0; i < EMERGENCIAS; i++) {
    const llegadas = new Map();
    const escuchar = (d) => llegadas.set(d.report.id, performance.now());
    socket.on('alert:emergency', escuchar);
    const t0 = performance.now();
    const r = await pedir(base, 'POST', '/api/reports/emergency', operario.token, {
      texto: 'emergencia, hay un herido en la zona 1',
      zonaActual: operario.sala.zonaId,
    });
    const id = r.ok ? r.datos.report.id : null;
    for (let k = 0; k < 500 && id && !llegadas.has(id); k++) {
      await new Promise((ok) => setTimeout(ok, 2));
    }
    socket.off('alert:emergency', escuchar);
    if (!id || !llegadas.has(id)) {
      errores++;
      continue;
    }
    emergencia.push(llegadas.get(id) - t0);
    await api(base, 'POST', `/api/reports/${id}/ack`, supervisor.token, {});
  }
  socket.disconnect();

  const datos = {
    proveedor: 'mock',
    cargaSistema: { antes: cargaAntes, despues: carga1min() },
    calentamientoDescartado: CALENTAMIENTO,
    draftMs: resumen(draft),
    confirmarHttpMs: resumen(confirmar),
    alertaSupervisorMs: resumen(alerta),
    alertaEmergenciaMs: resumen(emergencia),
    provisionales,
    errores,
  };
  console.table({
    'draft (mock)': datos.draftMs,
    'confirm (HTTP)': datos.confirmarHttpMs,
    'confirm → report:new': datos.alertaSupervisorMs,
    'emergencia → alert:emergency': datos.alertaEmergenciaMs,
  });
  log(`errores: ${errores}`);
  await guardar('rnf05-latencia-mock', datos);
} finally {
  await entorno.detener();
}
