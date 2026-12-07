// @ts-check
/**
 * RNF-15: 50 clientes Socket.IO autenticados en 6 salas que envían reportes a la vez (mock).
 *
 * Reparto: por sala, 1 supervisor y 7 clientes de operario (con las sesiones de los operarios de esa
 * sala), más 2 de la brigada. Cada ronda, los 42 clientes de operario hacen `draft` + `confirm` al
 * mismo tiempo. Se comprueba que cada alerta llega a **todos** los clientes de su sala y a ninguno
 * de otra (la brigada solo recibe las rojas, RF-11) y se miden las latencias.
 *
 * Solo hay un inicio de sesión por usuario (16 en total), dentro del límite de 20 por minuto.
 * Uso: `npm run eval:carga -- [--rondas 5] [--sin-build]`
 */
import {
  carga1min,
  compilar,
  entrar,
  espera,
  guardar,
  levantarEntorno,
  opcion,
  pedir,
  registro,
  resumen,
} from './lib/entorno.mjs';
import { conectar } from './lib/sockets.mjs';

const log = registro('carga');
const RONDAS = Number(opcion('rondas', '5'));
const OPERARIOS_POR_SALA = 7;
const SALAS = [
  { operarios: ['OP001', 'OP007'], supervisor: 'SUP001' },
  { operarios: ['OP003', 'OP008'], supervisor: 'SUP003' },
  { operarios: ['OP002'], supervisor: 'SUP002' },
  { operarios: ['OP004'], supervisor: 'SUP004' },
  { operarios: ['OP005'], supervisor: 'SUP005' },
  { operarios: ['OP006'], supervisor: 'SUP006' },
];
// Frases sin zona: se agrega la de cada sala.
const FRASES = [
  'hay un derrame de aceite junto al taller',
  'hay un cable pelado junto al tablero',
  'el piso está resbaloso cerca del comedor',
  'la baranda de la escalera está suelta',
  'hay olor a gas cerca de la galería norte',
];

compilar();
const entorno = await levantarEntorno();
try {
  const { base } = entorno;
  const cargaAntes = carga1min();
  const clientes = [];
  for (const sala of SALAS) {
    const sup = await entrar(base, sala.supervisor);
    const sesiones = [];
    for (const codigo of sala.operarios) sesiones.push(await entrar(base, codigo));
    clientes.push({ rol: 'supervisor', sala: sup.sala.slug, sesion: sup });
    for (let k = 0; k < OPERARIOS_POR_SALA; k++) {
      const sesion = sesiones[k % sesiones.length];
      if (sesion.sala.slug !== sup.sala.slug) {
        throw new Error(`${sesion.user.codigo} no está en ${sup.sala.slug}`);
      }
      clientes.push({ rol: 'operario', sala: sesion.sala.slug, sesion });
    }
  }
  for (const codigo of ['BRI001', 'BRI002']) {
    clientes.push({ rol: 'brigada', sala: null, sesion: await entrar(base, codigo) });
  }

  /** reportId → (índice del cliente → instante de la primera llegada) */
  const recibidos = new Map();
  const sockets = [];
  let desconexiones = 0;
  let cerrando = false;
  const tConexion = performance.now();
  await Promise.all(
    clientes.map(async (c, indice) => {
      const socket = await conectar(base, c.sesion, { sala: c.rol !== 'brigada' });
      sockets.push(socket);
      const anotar = (datos) => {
        const mapa = recibidos.get(datos.report.id) ?? new Map();
        if (!mapa.has(indice)) mapa.set(indice, performance.now());
        recibidos.set(datos.report.id, mapa);
      };
      socket.on('report:new', anotar);
      socket.on('alert:emergency', anotar);
      socket.on('disconnect', () => {
        if (!cerrando) desconexiones++;
      });
    }),
  );
  const conexionMs = Math.round(performance.now() - tConexion);
  const salas = new Set(clientes.map((c) => c.sala).filter(Boolean));
  log(`${clientes.length} clientes conectados en ${salas.size} salas (${conexionMs} ms)`);
  await espera(500);

  const operarios = clientes.filter((c) => c.rol === 'operario');
  const reportes = [];
  const errores = [];
  const inicio = performance.now();
  for (let ronda = 0; ronda < RONDAS; ronda++) {
    await Promise.all(
      operarios.map(async (c, k) => {
        const zona = c.sesion.sala.zonaNombre.toLowerCase();
        try {
          const d = await pedir(base, 'POST', '/api/reports/draft', c.sesion.token, {
            texto: `${FRASES[(k + ronda) % FRASES.length]} en la ${zona}`,
            clientId: `eval-carga-${ronda}-${k}`,
            zonaActual: c.sesion.sala.zonaId,
          });
          if (!d.ok) return void errores.push({ paso: 'draft', status: d.status });
          const confirmadoEn = performance.now();
          const r = await pedir(
            base,
            'POST',
            `/api/reports/${d.datos.report.id}/confirm`,
            c.sesion.token,
            {},
          );
          if (!r.ok) return void errores.push({ paso: 'confirm', status: r.status });
          reportes.push({
            id: d.datos.report.id,
            sala: c.sala,
            roja: d.datos.triage.severidad === 'rojo',
            draftMs: d.ms,
            confirmadoEn,
          });
        } catch (error) {
          errores.push({ paso: 'red', detalle: String(error) });
        }
      }),
    );
    log(`ronda ${ronda + 1}/${RONDAS} enviada`);
  }
  const duracionMs = performance.now() - inicio;
  // Margen para los eventos rezagados; antes de los 30 s del escalamiento de las rojas, que reenvía
  // a propósito la alerta a supervisores de otras salas (CU-04 5a).
  await espera(3000);
  const antesDelEscalamiento = performance.now() - inicio < 29_000;
  cerrando = true;
  const foto = new Map([...recibidos].map(([id, mapa]) => [id, new Map(mapa)]));
  for (const socket of sockets) socket.disconnect();

  let faltantes = 0;
  let fuera = 0;
  let esperadas = 0;
  const alertaSupervisor = [];
  const alertaTodos = [];
  for (const r of reportes) {
    const mapa = foto.get(r.id) ?? new Map();
    clientes.forEach((c, indice) => {
      const debe = c.sala === r.sala || (c.rol === 'brigada' && r.roja);
      const llego = mapa.has(indice);
      if (debe) {
        esperadas++;
        if (!llego) faltantes++;
        else {
          alertaTodos.push(mapa.get(indice) - r.confirmadoEn);
          if (c.rol === 'supervisor') alertaSupervisor.push(mapa.get(indice) - r.confirmadoEn);
        }
      } else if (llego) fuera++;
    });
  }

  const datos = {
    proveedor: 'mock',
    cargaSistema: { antes: cargaAntes, despues: carga1min() },
    clientes: clientes.length,
    usuariosDistintos: new Set(clientes.map((c) => c.sesion.user.id)).size,
    salas: salas.size,
    clientesQueEnvian: operarios.length,
    rondas: RONDAS,
    conexionTotalMs: conexionMs,
    reportesEnviados: reportes.length,
    reportesRojos: reportes.filter((r) => r.roja).length,
    reportesPorSegundo: Math.round((reportes.length / duracionMs) * 10000) / 10,
    errores: errores.length,
    detalleErrores: errores.slice(0, 10),
    desconexiones,
    entregasEsperadas: esperadas,
    entregasFaltantes: faltantes,
    entregasFueraDeSala: fuera,
    medidoAntesDelEscalamiento: antesDelEscalamiento,
    draftMs: resumen(reportes.map((r) => r.draftMs)),
    alertaSupervisorMs: resumen(alertaSupervisor),
    alertaTodosLosDestinatariosMs: resumen(alertaTodos),
  };
  console.table({
    draft: datos.draftMs,
    'confirm → supervisor': datos.alertaSupervisorMs,
    'confirm → destinatarios': datos.alertaTodosLosDestinatariosMs,
  });
  log(
    `reportes ${reportes.length}, errores ${errores.length}, faltantes ${faltantes}/${esperadas}, ` +
      `fuera de sala ${fuera}, desconexiones ${desconexiones}`,
  );
  await guardar('rnf15-carga', datos);
} finally {
  await entorno.detener();
}
