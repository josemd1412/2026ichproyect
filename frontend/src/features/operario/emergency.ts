import { create } from 'zustand';
import type { Protocol, Report, ReportUpdatedPayload } from '@safemine/shared';
import { getOfflineQueue, holdQueued, releaseQueued } from '../../core/offline';
import { api, ApiRequestError, toFriendlyMessage } from '../../core/api';
import { useSessionStore } from '../../core/store';
import {
  EMERGENCY_DETAILS_ADDED,
  EMERGENCY_OFFLINE,
  EMERGENCY_SELF_PROTECTION,
  emergencyAckMessage,
  FALSE_ALARM_DONE,
} from './emergencyCopy';
import { upsertMyReport } from './myReports';
import { MAX_PROTOCOL_STEPS } from './reportCopy';
import { getReportFlowDeps } from './reportFlow';
import { supervisorName } from './zoneCatalog';

/**
 * Emergencia en curso (P06, HU-07, CU-04; informe §10.3 Flujo 2). Se dispara manteniendo
 * "EMERGENCIA" 2 s o diciendo "emergencia" en P02/P04, sin confirmación (guía de voz §4):
 * `POST /api/reports/emergency` → vibración larga, "Alerta enviada. Primero ponte a salvo." y los
 * pasos del protocolo. El acuse ("Lucía y la brigada recibieron la alerta") llega por
 * `report:updated`. Sin conexión se muestra "Busca a tu supervisor o usa la radio" y se reintenta
 * (la cola offline completa es de FE6).
 */
export type EmergencyPhase = 'inactiva' | 'enviando' | 'enviada' | 'sin_conexion';

export interface EmergencyState {
  phase: EmergencyPhase;
  /** Lo que dijo el operario al disparar la emergencia por voz (se reenvía al reintentar). */
  texto: string | null;
  report: Report | null;
  protocolo: Protocol | null;
  instrucciones: string[];
  /** El supervisor o la brigada dio "Recibido". */
  recibida: boolean;
  recibidaMensaje: string | null;
  falsaAlarma: boolean;
  /** Mensaje del último problema (sin red o rechazo). */
  aviso: string | null;
  /** Descripción agregada después (PATCH emergency). */
  detalle: string | null;
  busy: boolean;
}

const INITIAL: EmergencyState = {
  phase: 'inactiva',
  texto: null,
  report: null,
  protocolo: null,
  instrucciones: [],
  recibida: false,
  recibidaMensaje: null,
  falsaAlarma: false,
  aviso: null,
  detalle: null,
  busy: false,
};

export const useEmergency = create<EmergencyState>()(() => ({ ...INITIAL }));

/** Espera entre reintentos sin conexión. */
export const EMERGENCY_RETRY_MS = 5000;

/** Instrucciones generales si no hay protocolo (las mismas ideas que el backend). */
const DEFAULT_STEPS = ['Aléjate del peligro.', 'Espera a la brigada en un lugar seguro.'];

let retryTimer: ReturnType<typeof setTimeout> | null = null;

/** Copia guardada en el celular de la emergencia que no pudo salir (RNF-06). */
let savedId: string | null = null;
let sending = false;

async function keepSafe(texto: string | null, zonaActual: string | null): Promise<void> {
  if (savedId) return;
  const clientId = `emergencia-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  savedId = clientId;
  holdQueued(clientId);
  await getOfflineQueue()
    .enqueue({ clientId, tipo: 'emergencia', texto: texto ?? '', zonaActual })
    .catch(() => undefined);
}

/** Ya salió por otra vía: se borra la copia. */
function dropSaved(): void {
  const id = savedId;
  if (!id) return;
  savedId = null;
  void getOfflineQueue()
    .remove(id)
    .catch(() => undefined)
    .finally(() => releaseQueued(id));
}

/** Se cierra P06 sin haberla enviado: la cola se encarga de enviarla. */
function handOverToQueue(): void {
  const id = savedId;
  if (!id) return;
  savedId = null;
  releaseQueued(id);
  void getOfflineQueue()
    .sync()
    .catch(() => undefined);
}

function clearRetry() {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
}

function stepsFrom(protocolo: Protocol | null): string[] {
  const steps = protocolo?.pasosInmediatos.slice(0, MAX_PROTOCOL_STEPS) ?? [];
  return steps.length > 0 ? steps : [...DEFAULT_STEPS];
}

/** ¿Es un fallo de red (o del servidor) que vale la pena reintentar? */
function isTransient(failure: unknown): boolean {
  return !(failure instanceof ApiRequestError) || failure.status === 0 || failure.status >= 500;
}

async function sendEmergency(first: boolean): Promise<boolean> {
  const deps = getReportFlowDeps();
  const { texto } = useEmergency.getState();
  const zonaActual = useSessionStore.getState().sala?.zonaId ?? null;
  sending = true;
  try {
    const res = await api.call('emergency', {
      body: { ...(texto ? { texto } : {}), zonaActual },
    });
    sending = false;
    dropSaved();
    if (useEmergency.getState().phase === 'inactiva') return false; // se cerró mientras esperaba
    clearRetry();
    useEmergency.setState({
      phase: 'enviada',
      report: res.report,
      protocolo: res.protocolo,
      instrucciones: res.instrucciones.slice(0, MAX_PROTOCOL_STEPS),
      aviso: null,
    });
    upsertMyReport(res.report);
    deps.feedback.vibrate('larga');
    // Tono calmado: primero la autoprotección, luego los pasos (HU-07, criterio 5).
    void deps.output().speak(`${EMERGENCY_SELF_PROTECTION} ${res.instrucciones.join(' ')}`);
    return true;
  } catch (failure) {
    sending = false;
    if (isTransient(failure)) await keepSafe(texto, zonaActual);
    if (useEmergency.getState().phase === 'inactiva') {
      handOverToQueue(); // se cerró P06 mientras se intentaba
      return false;
    }
    const aviso = isTransient(failure) ? EMERGENCY_OFFLINE : toFriendlyMessage(failure);
    useEmergency.setState({ phase: 'sin_conexion', aviso });
    if (first) {
      deps.feedback.vibrate('larga');
      void deps.output().speak(EMERGENCY_OFFLINE);
    }
    clearRetry();
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (useEmergency.getState().phase === 'sin_conexion') void sendEmergency(false);
    }, EMERGENCY_RETRY_MS);
    return false;
  }
}

/**
 * Dispara la emergencia (sin confirmación). Si ya hay una en curso no envía otra.
 * `texto`: lo que dijo el operario ("emergencia, compañero atrapado en zona 3").
 */
export function startEmergency(options: { texto?: string | null } = {}): Promise<boolean> {
  const { phase } = useEmergency.getState();
  if (phase === 'enviando' || phase === 'enviada' || phase === 'sin_conexion') {
    return Promise.resolve(false);
  }
  clearRetry();
  useEmergency.setState({ ...INITIAL, phase: 'enviando', texto: options.texto?.trim() || null });
  return sendEmergency(true);
}

/** Reintenta ya (botón "Reintentar" de P06 sin conexión). */
export function retryEmergency(): Promise<boolean> {
  if (useEmergency.getState().phase !== 'sin_conexion') return Promise.resolve(false);
  clearRetry();
  useEmergency.setState({ phase: 'enviando' });
  return sendEmergency(false);
}

/**
 * Emergencia que detectó el triage y ya envió `confirmReport` (HU-07, criterio 3): P06 la adopta
 * para mostrar el acuse y permitir "falsa alarma". La voz y la vibración ya ocurrieron.
 */
export function adoptEmergency(report: Report, protocolo: Protocol | null): void {
  clearRetry();
  useEmergency.setState({
    ...INITIAL,
    phase: 'enviada',
    report,
    protocolo,
    instrucciones: stepsFrom(protocolo),
  });
  upsertMyReport(report);
}

/** Acuse de la emergencia (`report:updated` del autor): "Lucía y la brigada recibieron…". */
export function receiveEmergencyUpdate(payload: ReportUpdatedPayload): void {
  const state = useEmergency.getState();
  if (!state.report || state.report.id !== payload.report.id) return;
  const recibido = ['RECIBIDO', 'EN_ATENCION', 'CERRADO'].includes(payload.aEstado);
  useEmergency.setState({ report: payload.report });
  if (!recibido || state.recibida) return;
  const message = emergencyAckMessage(supervisorName());
  useEmergency.setState({ recibida: true, recibidaMensaje: message });
  const deps = getReportFlowDeps();
  deps.feedback.vibrate('doble');
  void deps.output().speak(message, { interrupt: false });
}

/** El operario habló después: completa la descripción (`PATCH /reports/:id/emergency`, CU-04). */
export async function completeEmergency(texto: string): Promise<boolean> {
  const { report, busy } = useEmergency.getState();
  const clean = texto.trim();
  if (!report || busy || !clean) return false;
  const output = getReportFlowDeps().output();
  useEmergency.setState({ busy: true });
  try {
    const res = await api.call('completeEmergency', {
      params: { id: report.id },
      body: { texto: clean },
    });
    useEmergency.setState({ busy: false, report: res.report, detalle: clean });
    upsertMyReport(res.report);
    void output.speak(EMERGENCY_DETAILS_ADDED);
    return true;
  } catch (failure) {
    useEmergency.setState({ busy: false });
    void output.speak(toFriendlyMessage(failure));
    return false;
  }
}

/** "Fue falsa alarma" (HU-08, criterio 3): `POST /undo` marca la alerta roja como falsa alarma. */
export async function markFalseAlarm(): Promise<boolean> {
  const { report, busy } = useEmergency.getState();
  if (!report || busy) return false;
  const output = getReportFlowDeps().output();
  useEmergency.setState({ busy: true });
  try {
    const res = await api.call('undoReport', { params: { id: report.id }, body: {} });
    useEmergency.setState({ busy: false, falsaAlarma: true, report: res.report });
    upsertMyReport(res.report);
    void output.speak(FALSE_ALARM_DONE);
    return true;
  } catch (failure) {
    const message = toFriendlyMessage(failure);
    useEmergency.setState({ busy: false, aviso: message });
    void output.speak(message);
    return false;
  }
}

/** Cierra P06 (o tests). */
export function resetEmergency(): void {
  clearRetry();
  if (!sending) handOverToQueue();
  useEmergency.setState({ ...INITIAL });
}
