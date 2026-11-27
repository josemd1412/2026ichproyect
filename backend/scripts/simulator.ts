/**
 * Simulador de operarios en vivo (BE12; HU-22 criterio 2, RF-21).
 *
 * Inicia sesión como 1 o 2 operarios de una sala (datos del seed) y envía reportes realistas cada N
 * segundos por la API real: `POST /api/reports/draft` + `/confirm` y, de vez en cuando,
 * `POST /api/reports/emergency`. Con `supervisor: true` también inicia sesión como el supervisor de
 * la sala, se une a ella por Socket.IO (`room:join`), muestra cada alerta que llega y da el acuse
 * (`POST /api/reports/:id/ack`). Sirve para demostrar el dashboard sin una operación real.
 *
 * La lógica vive aquí (sin `process`) para probarla; `simulate.ts` es la línea de comandos.
 */
import type {
  AlertEmergencyPayload,
  AuthResponse,
  ClientToServerEvents,
  ConfirmResponse,
  DraftResponse,
  EmergencyResponse,
  ReportNewPayload,
  ReportResponse,
  RoomJoinAck,
  ServerToClientEvents,
} from '@safemine/shared';
import { io, type Socket } from 'socket.io-client';
import { roomSlug, SEED_SHIFTS, SEED_USERS } from '../prisma/seed/00-base';
import { SEED_DEMO_USERS } from '../prisma/seed/20-users';
import { createRng } from '../prisma/seed/40-reports';

export interface SimulateOptions {
  /** URL del backend (por defecto http://localhost:3000). */
  url: string;
  /** Sala destino, por ejemplo `zona-1-dia`. */
  sala: string;
  /** Segundos entre reportes. */
  intervaloSeg: number;
  /** Reportes a enviar; `null` = sin límite (hasta Ctrl+C). */
  cantidad: number | null;
  /** Si es `false`, nunca envía emergencias. */
  emergencias: boolean;
  /** Hace también de supervisor: escucha la sala y da el acuse. */
  supervisor: boolean;
  /** Semilla del generador de frases (reproducible). */
  semilla: number;
  /** Salida de texto (por defecto, `console.log`). */
  log?: (linea: string) => void;
  /** Detiene la simulación (Ctrl+C). */
  signal?: AbortSignal;
}

export interface SimulationResult {
  enviados: number;
  emergencias: number;
  fallidos: number;
  /** Alertas recibidas por el supervisor a través de Socket.IO. */
  recibidosEnSala: number;
  acuses: number;
}

/** Credenciales de demostración de una sala (del seed). */
export interface DemoCredential {
  codigo: string;
  nombre: string;
  pin: string;
}

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const SEVERITY_LABEL = { verde: 'verde', ambar: 'ámbar', rojo: 'rojo' } as const;

/** Frases que dicta un operario; `{z}` es el número de zona. */
const FRASES: readonly string[] = [
  'Reporto derrame de aceite en zona {z}, cerca del chute, puede resbalar alguien.',
  'Hay planchón suelto en la zona {z}, en el techo del tajo, falta desatar.',
  'El andamio de la zona {z} no tiene rodapié, se pueden caer herramientas.',
  'Hay un cable pelado al lado del tablero eléctrico de la zona {z}.',
  'Un compañero está sin casco en la rampa de la zona {z}.',
  'La baranda de la escalera en zona {z} está suelta.',
  'El scoop está botando petróleo en la galería de la zona {z}.',
  'Se cayó una herramienta desde la plataforma en zona {z}, casi le cae a alguien.',
  'Sale humo del tablero de la chancadora en zona {z}.',
  'Huele a gas en el crucero de la zona {z}, la ventilación no jala.',
  'El volquete pasó corriendo por la rampa de la zona {z}.',
  'El piso del buzón en zona {z} está resbaloso por el lodo.',
];

const FRASES_EMERGENCIA: readonly string[] = [
  'Emergencia, un compañero está herido en la zona {z}, se golpeó la cabeza.',
  'Emergencia, hubo un derrumbe en el tajo de la zona {z}.',
];

/** Todos los usuarios de demostración con sala fija, con su slug de sala. */
function catalog(): { codigo: string; nombre: string; pin: string; rol: string; sala: string }[] {
  const base = SEED_USERS.filter((u) => u.rol === 'operario' || u.rol === 'supervisor').map(
    (u) => ({ ...u, sala: roomSlug('Zona 1', 'dia') }),
  );
  const demo = SEED_DEMO_USERS.flatMap((u) =>
    u.zona && u.turno ? [{ ...u, sala: roomSlug(u.zona, u.turno) }] : [],
  );
  return [...base, ...demo];
}

/** Salas válidas (zona × turno del seed). */
export function knownRooms(): string[] {
  return ['Zona 1', 'Zona 2', 'Zona 3'].flatMap((z) => SEED_SHIFTS.map((s) => roomSlug(z, s.slug)));
}

/** Hasta 2 operarios y el supervisor de la sala, según el seed. */
export function credentialsFor(sala: string): {
  operarios: DemoCredential[];
  supervisor: DemoCredential | null;
} {
  const enSala = catalog().filter((u) => u.sala === sala);
  const pick = ({ codigo, nombre, pin }: DemoCredential) => ({ codigo, nombre, pin });
  return {
    operarios: enSala
      .filter((u) => u.rol === 'operario')
      .slice(0, 2)
      .map(pick),
    supervisor: enSala.filter((u) => u.rol === 'supervisor').map(pick)[0] ?? null,
  };
}

/** Error de la API con su mensaje en español. */
export class SimulatorError extends Error {}

async function api<T>(
  base: string,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(new URL(path, base), {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    throw new SimulatorError(
      `No se pudo conectar con ${base} (${(error as Error).message}). ¿Está corriendo "npm run dev"?`,
    );
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : null;
  if (!res.ok) {
    const mensaje =
      data && typeof data === 'object' && 'mensaje' in data ? String(data.mensaje) : text;
    throw new SimulatorError(`${method} ${path} respondió ${res.status}: ${mensaje}`);
  }
  return data as T;
}

function login(base: string, cred: DemoCredential): Promise<AuthResponse> {
  return api<AuthResponse>(base, 'POST', '/api/auth/pin', { userId: cred.codigo, pin: cred.pin });
}

/** Espera `ms` o hasta que se aborte. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });
}

function hora(): string {
  return new Date().toLocaleTimeString('es-PE', { hour12: false });
}

/** Ejecuta la simulación hasta completar `cantidad` o hasta que se aborte. */
export async function runSimulation(options: SimulateOptions): Promise<SimulationResult> {
  const log = (linea: string) => (options.log ?? console.log)(`[${hora()}] ${linea}`);
  const { url, sala, signal } = options;
  const rng = createRng(options.semilla);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const result: SimulationResult = {
    enviados: 0,
    emergencias: 0,
    fallidos: 0,
    recibidosEnSala: 0,
    acuses: 0,
  };

  if (!knownRooms().includes(sala)) {
    throw new SimulatorError(
      `La sala "${sala}" no existe. Salas válidas: ${knownRooms().join(', ')}.`,
    );
  }
  const creds = credentialsFor(sala);
  if (creds.operarios.length === 0) {
    throw new SimulatorError(`El seed no tiene operarios en la sala "${sala}".`);
  }

  // 1. Sesiones de los operarios.
  const operarios: { cred: DemoCredential; session: AuthResponse }[] = [];
  for (const cred of creds.operarios) {
    const session = await login(url, cred);
    if (session.sala?.slug !== sala) {
      log(
        `Aviso: ${cred.nombre} (${cred.codigo}) tiene asignada la sala ${session.sala?.slug ?? 'ninguna'}, no ${sala}.`,
      );
    }
    operarios.push({ cred, session });
    log(`Sesión iniciada como ${cred.nombre} (${cred.codigo}), operario de la sala ${sala}.`);
  }
  const salaInfo = operarios[0]!.session.sala;
  const numeroZona = (salaInfo?.zonaNombre ?? sala).replace(/\D/g, '') || '1';

  // 2. Supervisor opcional: escucha la sala y da el acuse.
  let socket: Client | null = null;
  let supToken: string | null = null;
  const acuses: Promise<void>[] = [];
  if (options.supervisor) {
    if (!creds.supervisor || !salaInfo) {
      log(`No hay supervisor de demostración para ${sala}; se omite el acuse.`);
    } else {
      const sup = await login(url, creds.supervisor);
      supToken = sup.token;
      const supName = creds.supervisor.nombre;
      socket = io(url, {
        auth: { token: sup.token },
        transports: ['websocket'],
        reconnection: false,
      });
      await new Promise<void>((resolve, reject) => {
        socket!.once('connect', () => resolve());
        socket!.once('connect_error', (e) => reject(new SimulatorError(`Socket.IO: ${e.message}`)));
      });
      const ack = await new Promise<RoomJoinAck>((resolve) =>
        socket!.emit('room:join', { zonaId: salaInfo.zonaId, turnoId: salaInfo.turnoId }, resolve),
      );
      if (!ack.ok) throw new SimulatorError(`No se pudo unir a la sala: ${ack.error}`);
      log(`Supervisor ${supName} (${creds.supervisor.codigo}) escuchando ${ack.room}.`);

      const seen = new Set<string>();
      const onAlert = (tipoEvento: string) => (p: ReportNewPayload | AlertEmergencyPayload) => {
        const r = p.report;
        if (seen.has(r.id)) return;
        seen.add(r.id);
        result.recibidosEnSala += 1;
        log(
          `  [sala] ${supName} recibió ${tipoEvento}: ${r.tipo} · ${SEVERITY_LABEL[r.severidadIA]} (reporte ${r.id}).`,
        );
        acuses.push(
          sleep(1500, signal).then(async () => {
            if (signal?.aborted) return;
            try {
              await api<ReportResponse>(url, 'POST', `/api/reports/${r.id}/ack`, {}, supToken!);
              result.acuses += 1;
              log(`  [sala] ${supName} dio el acuse: el reporte ${r.id} pasa a RECIBIDO.`);
            } catch (error) {
              log(`  [sala] No se pudo dar el acuse: ${(error as Error).message}`);
            }
          }),
        );
      };
      socket.on('report:new', onAlert('report:new'));
      socket.on('alert:emergency', onAlert('alert:emergency'));
    }
  }

  // 3. Bucle de reportes.
  log(
    `Enviando un reporte cada ${options.intervaloSeg} s a ${sala}` +
      (options.cantidad === null ? ' (Ctrl+C para terminar).' : ` (${options.cantidad} en total).`),
  );
  for (let n = 1; options.cantidad === null || n <= options.cantidad; n++) {
    if (signal?.aborted) break;
    const { cred, session } = operarios[(n - 1) % operarios.length]!;
    // Una emergencia cada ~8 reportes, nunca en el primero.
    const emergencia = options.emergencias && n > 1 && rng() < 0.12;
    const texto = pick(emergencia ? FRASES_EMERGENCIA : FRASES).replace('{z}', numeroZona);
    try {
      if (emergencia) {
        const res = await api<EmergencyResponse>(
          url,
          'POST',
          '/api/reports/emergency',
          { texto, zonaActual: salaInfo?.zonaId ?? null },
          session.token,
        );
        result.emergencias += 1;
        result.enviados += 1;
        log(
          `${cred.codigo} activó una EMERGENCIA: "${texto}" → ${res.report.estado} (${res.report.id}).`,
        );
      } else {
        const draft = await api<DraftResponse>(
          url,
          'POST',
          '/api/reports/draft',
          {
            texto,
            zonaActual: salaInfo?.zonaId ?? null,
            clientId: `sim-${Date.now().toString(36)}-${n}`,
          },
          session.token,
        );
        const t = draft.triage;
        log(
          `${cred.codigo} dictó: "${texto}" → ${t.tipo} · ${SEVERITY_LABEL[t.severidad]} · ${t.zona ?? 'sin zona'}` +
            (draft.provisional ? ' (provisional)' : ''),
        );
        const conf = await api<ConfirmResponse>(
          url,
          'POST',
          `/api/reports/${draft.report.id}/confirm`,
          undefined,
          session.token,
        );
        result.enviados += 1;
        log(
          `${cred.codigo} confirmó el envío: reporte ${conf.report.id} en estado ${conf.report.estado}.`,
        );
      }
    } catch (error) {
      result.fallidos += 1;
      log(`Error al enviar el reporte ${n}: ${(error as Error).message}`);
    }
    if (options.cantidad !== null && n >= options.cantidad) break;
    await sleep(options.intervaloSeg * 1000, signal);
  }

  // 4. Cierre ordenado: espera los acuses pendientes y desconecta.
  if (socket) {
    await sleep(signal?.aborted ? 0 : 2500, signal);
    await Promise.all(acuses);
    socket.disconnect();
  }
  log(
    `Simulación terminada: ${result.enviados} reportes enviados (${result.emergencias} emergencias), ` +
      `${result.fallidos} con error` +
      (options.supervisor
        ? `, ${result.recibidosEnSala} recibidos en la sala y ${result.acuses} acuses.`
        : '.'),
  );
  return result;
}
