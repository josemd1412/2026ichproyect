import { create } from 'zustand';
import type {
  ConfirmationMode,
  ConfirmResponse,
  DraftResponse,
  Protocol,
  Report,
  ReportPatchRequest,
  TriageResult,
} from '@safemine/shared';
import { api, toFriendlyMessage } from '../../core/api';
import { createFeedback } from '../../core/feedback';
import { draftOrQueue } from '../../core/offline';
import type { Feedback } from '../../core/feedback';
import { getSessionTelemetry, useSessionStore } from '../../core/store';
import type { TelemetryClient } from '../../core/telemetry';
import { getSpeechOutput } from '../../core/voice';
import type { CorrectableField, SpeechInput, SpeechOutput } from '../../core/voice';
import { adaptToEmotion } from './emotionPacing';
import {
  DISCARD_RESTORED_MESSAGE,
  DISCARD_UNDO_SECONDS,
  DISCARDED_MESSAGE,
  EMERGENCY_SENT_MESSAGE,
  LEFT_AS_DRAFT_MESSAGE,
  SEND_FAILED_PREFIX,
} from './reportCopy';

/**
 * Reporte en curso (memoria inmediata de la guía de voz §5): borrador del triage, modo de
 * confirmación, correcciones, envío y telemetría del diálogo. Las pantallas P02–P05 y P04b solo
 * leen este *store* y llaman a sus acciones; las frases del asistente se dicen desde aquí para que
 * cada paso se anuncie una sola vez.
 *
 * Flujo: `inactivo → procesando → (aclaracion ↔) semaforo → enviando → enviado → inactivo`.
 */

export type FlowPhase =
  'inactivo' | 'procesando' | 'semaforo' | 'aclaracion' | 'enviando' | 'enviado';

export interface DraftState {
  report: Report;
  triage: TriageResult;
  protocolo: Protocol | null;
  /** Mensaje del asistente (también se muestra como texto). */
  mensaje: string;
  confirmacion: ConfirmationMode;
  provisional: boolean;
}

/** Zona conocida por el cliente (`Zona 3` → corto `3`). */
export interface ZoneOption {
  id: string;
  nombre: string;
  corto: string;
}

/** Reporte descartado que aún se puede recuperar (EVF.3). */
export interface DiscardedReport {
  draft: DraftState;
  clientId: string | null;
  /** Fin del plazo para deshacer (`Date.now()` en ms). */
  until: number;
}

/** Acción "Deshacer" de P05 (la conecta FE5 con `POST /api/reports/:id/undo`). */
export type UndoHandler = (reportId: string) => void | Promise<void>;

export interface ReportFlowState {
  phase: FlowPhase;
  clientId: string | null;
  /** Lo que dijo el operario (se muestra en P03 mientras se procesa). */
  transcript: string | null;
  draft: DraftState | null;
  /** Campo recién corregido, que P04 resalta (HU-06, criterio 4). */
  highlight: CorrectableField | null;
  sent: ConfirmResponse | null;
  /** Envío de una emergencia (confirmación `ninguna`). */
  emergencia: boolean;
  /** Aviso para P02 al volver ("Reporte descartado"). */
  notice: string | null;
  /** Turnos del diálogo del reporte en curso (telemetría). */
  turns: number;
  startedAt: number | null;
  /** Una petición en curso (corrección o envío): los botones esperan. */
  busy: boolean;
  /** Aumenta cada vez que termina una pregunta del asistente (reinicia el plazo de 15 s). */
  promptSeq: number;
  /** Repreguntas por silencio en la pregunta actual (máximo 1, HU-06 criterio 6). */
  reprompts: number;
  /** El operario intervino (presionó o tocó) durante el reporte actual. */
  userActed: boolean;
  /** Zonas aprendidas de la sesión y de los triages (no hay catálogo de zonas en la API). */
  zones: ZoneOption[];
  undoHandler: UndoHandler | null;
  /** EVF.1: fin de la espera mínima antes del envío implícito (`Date.now()` en ms). */
  autoSendAt: number | null;
  /** EVF.3: último descarte, recuperable durante 10 s. */
  discarded: DiscardedReport | null;
}

const INITIAL: Omit<ReportFlowState, 'zones' | 'undoHandler' | 'discarded'> = {
  phase: 'inactivo',
  clientId: null,
  transcript: null,
  draft: null,
  highlight: null,
  sent: null,
  emergencia: false,
  notice: null,
  turns: 0,
  startedAt: null,
  busy: false,
  promptSeq: 0,
  reprompts: 0,
  userActed: false,
  autoSendAt: null,
};

export const useReportFlow = create<ReportFlowState>()(() => ({
  ...INITIAL,
  zones: [],
  undoHandler: null,
  discarded: null,
}));

/**
 * EVF.1: tiempo mínimo que P04 queda visible antes del envío implícito. Con el TTS silenciado
 * (modo silencio o voz inaudible) la frase "termina" al instante; así el operario con hipoacusia
 * alcanza a leer qué se envía y puede tocar Corregir o Cancelar.
 */
export const IMPLICIT_MIN_VISIBLE_MS = 3000;
/** EVF.3: plazo para deshacer un descarte antes de anularlo en el servidor. */
export const DISCARD_UNDO_MS = DISCARD_UNDO_SECONDS * 1000;

// ── Dependencias (inyectables en tests) ─────────────────────────────────────

export interface ReportFlowDeps {
  /** Motor de ASR. `undefined`: el de `createSpeechInput()` (por defecto en `usePushToTalk`). */
  input: SpeechInput | null | undefined;
  output: () => SpeechOutput;
  feedback: Feedback;
  telemetry: () => TelemetryClient;
  now: () => number;
  newClientId: () => string;
}

function randomClientId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Se usa la alternativa de abajo.
  }
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function defaultDeps(): ReportFlowDeps {
  return {
    input: undefined,
    output: getSpeechOutput,
    // Los bips respetan el modo silencio (RF-02); la vibración siempre acompaña.
    feedback: createFeedback({ isSilent: () => getSpeechOutput().silent }),
    telemetry: getSessionTelemetry,
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    newClientId: randomClientId,
  };
}

let deps: ReportFlowDeps = defaultDeps();

export function getReportFlowDeps(): ReportFlowDeps {
  return deps;
}

/** Cambia dependencias (tests, o un motor de ASR elegido por la app). */
export function configureReportFlow(partial: Partial<ReportFlowDeps>): void {
  deps = { ...deps, ...partial };
}

/** Vuelve al estado inicial y a las dependencias por defecto (tests). */
export function resetReportFlow(): void {
  deps = defaultDeps();
  clearDiscardTimer();
  useReportFlow.setState({ ...INITIAL, zones: [], undoHandler: null, discarded: null });
}

// ── Zonas ──────────────────────────────────────────────────────────────────

export function shortZoneName(nombre: string): string {
  return nombre.replace(/^zona\s+/i, '').trim() || nombre;
}

function normalizeZone(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(en |la |el )+/, '')
    .replace(/^(zona|nivel|numero)\s+/, '')
    .replace(/[.,;:!?¿¡]/g, '')
    .trim();
}

/** Zona de la sala asignada (la "zona actual" del operario). */
export function currentZone(): ZoneOption | null {
  const sala = useSessionStore.getState().sala;
  if (!sala) return null;
  return { id: sala.zonaId, nombre: sala.zonaNombre, corto: shortZoneName(sala.zonaNombre) };
}

/** Zonas conocidas: primero la actual, luego las aprendidas. */
export function knownZones(): ZoneOption[] {
  const result: ZoneOption[] = [];
  const add = (zone: ZoneOption | null) => {
    if (zone && !result.some((z) => z.id === zone.id)) result.push(zone);
  };
  add(currentZone());
  for (const zone of useReportFlow.getState().zones) add(zone);
  return result;
}

/** Agrega zonas conocidas (por ejemplo, desde un futuro `GET /api/zones`). */
export function registerZones(zones: readonly ZoneOption[]): void {
  const current = useReportFlow.getState().zones;
  const merged = [...current];
  for (const zone of zones) {
    const index = merged.findIndex((z) => z.id === zone.id);
    if (index >= 0) merged[index] = zone;
    else merged.push(zone);
  }
  useReportFlow.setState({ zones: merged });
}

/** "3", "zona 3", "Zona 3" → la zona conocida con ese nombre, o `null`. */
export function resolveZone(value: string | null | undefined): ZoneOption | null {
  if (!value) return null;
  const wanted = normalizeZone(value);
  if (!wanted) return null;
  return (
    knownZones().find(
      (z) => normalizeZone(z.corto) === wanted || normalizeZone(z.nombre) === wanted,
    ) ?? null
  );
}

function zoneById(id: string | null): ZoneOption | null {
  if (!id) return null;
  return knownZones().find((z) => z.id === id) ?? null;
}

// ── Utilidades ─────────────────────────────────────────────────────────────

function phaseFor(draft: DraftState): FlowPhase {
  // Sin zona se pregunta con botones (P04b, HU-03 criterio 2). La emergencia nunca se frena.
  if (draft.confirmacion !== 'ninguna' && !draft.report.zonaId) return 'aclaracion';
  return 'semaforo';
}

/** Dice una frase y, al terminar, marca que empieza el plazo de respuesta. */
export async function speakPrompt(texto: string): Promise<void> {
  await deps.output().speak(texto);
  useReportFlow.setState((s) => ({ promptSeq: s.promptSeq + 1 }));
}

function addTurn() {
  useReportFlow.setState((s) => ({ turns: s.turns + 1 }));
}

function trackDialog(reportId: string | null, fallo = false) {
  const s = useReportFlow.getState();
  const elapsed = s.startedAt === null ? 0 : deps.now() - s.startedAt;
  deps.telemetry().trackLatency('logica', elapsed, { reportId, turno: s.turns, fallo });
}

function backToStart(notice: string | null) {
  const { zones, undoHandler } = useReportFlow.getState();
  useReportFlow.setState({ ...INITIAL, zones, undoHandler, notice });
}

// ── Descarte con deshacer (EVF.3) ──────────────────────────────────────────

let discardTimer: ReturnType<typeof setTimeout> | null = null;

function clearDiscardTimer() {
  if (discardTimer !== null) clearTimeout(discardTimer);
  discardTimer = null;
}

/** Anula en el servidor el borrador descartado (`POST /reports/:id/cancel`, CU-02 paso 9b). */
function cancelOnServer(draft: DraftState) {
  if (draft.report.estado !== 'BORRADOR') return;
  // No se espera la respuesta: sin red el borrador solo queda sin enviar (la cola es de FE6).
  void api
    .call('cancelReport', { params: { id: draft.report.id }, body: {} })
    .catch(() => undefined);
}

/** Vence el plazo (o empieza otro reporte): el descarte ya no se puede deshacer. */
export function commitDiscard(): void {
  clearDiscardTimer();
  const { discarded, notice } = useReportFlow.getState();
  if (!discarded) return;
  useReportFlow.setState({
    discarded: null,
    notice: notice === DISCARDED_MESSAGE ? null : notice,
  });
  cancelOnServer(discarded.draft);
}

// ── Acciones ───────────────────────────────────────────────────────────────

/** El operario presionó o tocó algo durante el reporte (cancela el envío implícito). */
export function markUserActed(): void {
  if (!useReportFlow.getState().userActed) useReportFlow.setState({ userActed: true });
}

/** Borra el aviso de P02 (al empezar a hablar de nuevo). */
export function clearNotice(): void {
  if (useReportFlow.getState().notice) useReportFlow.setState({ notice: null });
}

/**
 * Crea el borrador con el triage (`POST /api/reports/draft`) con un `clientId` aleatorio y la zona
 * de la sala como zona actual. Registra la latencia del borrador (etapa `llm`).
 */
export async function submitReport(texto: string): Promise<DraftResponse | null> {
  const state = useReportFlow.getState();
  if (state.phase === 'procesando' || state.phase === 'enviando') return null;
  // Un reporte nuevo cierra el plazo de deshacer del anterior (EVF.3).
  commitDiscard();
  const clientId = deps.newClientId();
  const startedAt = deps.now();
  const { zones, undoHandler } = state;
  useReportFlow.setState({
    ...INITIAL,
    zones,
    undoHandler,
    phase: 'procesando',
    clientId,
    transcript: texto,
    turns: 1,
    startedAt,
  });

  let response: DraftResponse;
  try {
    const sala = useSessionStore.getState().sala;
    // Sin señal (FE6): clasifica por reglas, encola y devuelve un borrador local "Pendiente".
    response = await draftOrQueue(
      { texto, clientId, zonaActual: sala?.zonaId ?? null },
      { actual: currentZone(), resolve: resolveZone },
    );
  } catch (failure) {
    deps.telemetry().trackLatency('llm', deps.now() - startedAt, { fallo: true, turno: 1 });
    if (useReportFlow.getState().clientId !== clientId) return null;
    const message = toFriendlyMessage(failure);
    backToStart(message);
    void deps.output().speak(message);
    return null;
  }

  deps.telemetry().trackLatency('llm', deps.now() - startedAt, {
    reportId: response.report.id,
    turno: 1,
    confianza: response.triage.confianza,
  });
  // Otro reporte empezó o se canceló mientras esperábamos.
  if (useReportFlow.getState().clientId !== clientId) return null;

  if (response.report.zonaId && response.triage.zona) {
    registerZones([
      {
        id: response.report.zonaId,
        nombre: `Zona ${response.triage.zona}`,
        corto: response.triage.zona,
      },
    ]);
  }

  // FE7: con estrés o miedo la voz baja 0.1× por un rato (HU-12; el servidor antepone la frase).
  adaptToEmotion(response.triage.emocionInferida, deps.output());

  const draft: DraftState = {
    report: response.report,
    triage: response.triage,
    protocolo: response.protocolo,
    mensaje: response.mensaje,
    confirmacion: response.confirmacion,
    provisional: response.provisional,
  };
  const phase = phaseFor(draft);
  const shownAt = Date.now();
  useReportFlow.setState({ draft, phase });

  if (draft.confirmacion === 'ninguna') {
    // Emergencia: se envía sin preguntar (RF-10) y P06 la muestra (EVF.2, `useFlowRoute`).
    await confirmReport({ emergencia: true });
    return response;
  }

  await speakPrompt(draft.mensaje);

  if (draft.confirmacion === 'implicita' && phase === 'semaforo') {
    // EVF.1: P04 queda visible al menos 3 s, con cuenta regresiva, antes de enviarse solo.
    const wait = IMPLICIT_MIN_VISIBLE_MS - (Date.now() - shownAt);
    if (wait > 0 && stillWaitingImplicit(clientId)) {
      useReportFlow.setState({ autoSendAt: Date.now() + wait });
      await new Promise((done) => setTimeout(done, wait));
      if (useReportFlow.getState().clientId === clientId) {
        useReportFlow.setState({ autoSendAt: null });
      }
    }
    // Si el operario presionó o tocó mientras hablaba o esperaba, ya no se envía solo.
    if (stillWaitingImplicit(clientId)) await confirmReport();
  }
  return response;
}

function stillWaitingImplicit(clientId: string): boolean {
  const now = useReportFlow.getState();
  return now.clientId === clientId && now.phase === 'semaforo' && !now.userActed;
}

/**
 * Corrige campos del borrador (`PATCH /api/reports/:id`, RF-09) y vuelve a pedir confirmación.
 * `spoken` reemplaza el mensaje del servidor por una frase más corta ("Listo, zona 3. ¿Lo envío?").
 */
export async function correctReport(
  patch: ReportPatchRequest,
  campo: CorrectableField,
  spoken?: string,
): Promise<boolean> {
  const state = useReportFlow.getState();
  const draft = state.draft;
  if (!draft || state.busy) return false;
  addTurn();
  useReportFlow.setState({ busy: true });
  try {
    const res = await api.call('patchReport', { params: { id: draft.report.id }, body: patch });
    const current = useReportFlow.getState().draft;
    if (!current || current.report.id !== draft.report.id) return false;
    const zone = zoneById(res.report.zonaId);
    const tipoCambio = res.report.tipo !== current.report.tipo;
    const next: DraftState = {
      ...current,
      report: res.report,
      triage: {
        ...current.triage,
        tipo: res.report.tipo,
        severidad: tipoCambio ? res.report.severidadIA : current.triage.severidad,
        zona: zone?.corto ?? current.triage.zona,
        ubicacion: res.report.ubicacion,
        descripcion: res.report.descripcion,
        personasAfectadas: res.report.personasAfectadas,
        faltantes: current.triage.faltantes.filter((f) => !(f === 'zona' && res.report.zonaId)),
      },
      // Un tipo nuevo trae otro protocolo: su cita llega en el mensaje del servidor.
      protocolo: tipoCambio ? null : current.protocolo,
      mensaje: res.mensaje,
      confirmacion: res.confirmacion,
    };
    useReportFlow.setState({
      draft: next,
      highlight: campo,
      busy: false,
      reprompts: 0,
      userActed: true,
      phase: phaseFor(next),
    });
    if (next.confirmacion === 'ninguna') {
      await confirmReport({ emergencia: true });
      return true;
    }
    await speakPrompt(spoken && res.confirmacion === 'explicita' ? spoken : res.mensaje);
    return true;
  } catch (failure) {
    useReportFlow.setState({ busy: false });
    await speakPrompt(toFriendlyMessage(failure));
    return false;
  }
}

/** Envía el borrador (`POST /api/reports/:id/confirm`): doble vibración y P05 (HU-06, criterio 3). */
export async function confirmReport(options: { emergencia?: boolean } = {}): Promise<boolean> {
  const state = useReportFlow.getState();
  const draft = state.draft;
  if (!draft || state.phase === 'enviando' || state.phase === 'enviado') return false;
  const emergencia = options.emergencia ?? draft.confirmacion === 'ninguna';
  const previous = state.phase;
  useReportFlow.setState({ phase: 'enviando', busy: true });

  let res: ConfirmResponse;
  try {
    if (draft.report.estado !== 'BORRADOR') {
      // Ya enviado por el servidor (p. ej., una emergencia): solo se muestra P05.
      res = {
        report: draft.report,
        reconocimiento: { mensaje: EMERGENCY_SENT_MESSAGE, racha: 0, insigniasNuevas: [] },
        deshacerHasta: new Date().toISOString(),
      };
    } else {
      res = await api.call('confirmReport', { params: { id: draft.report.id }, body: {} });
    }
  } catch (failure) {
    useReportFlow.setState({ phase: previous, busy: false });
    await speakPrompt(`${SEND_FAILED_PREFIX} ${toFriendlyMessage(failure)}`);
    return false;
  }

  deps.feedback.vibrate(emergencia ? 'larga' : 'doble');
  useReportFlow.setState({ phase: 'enviado', sent: res, emergencia, busy: false });
  trackDialog(res.report.id);
  void deps
    .output()
    .speak(
      emergencia
        ? `${EMERGENCY_SENT_MESSAGE} ${res.reconocimiento.mensaje}`
        : res.reconocimiento.mensaje,
    );
  return true;
}

/**
 * "cancelar" o "no": descarta el reporte y vuelve a P02 con "Reporte descartado" (HU-06, 5).
 *
 * EVF.3 (guía de voz §8, ningún comando corto es irreversible): P02 ofrece "Deshacer (10 s)". La
 * anulación en el servidor (`POST /reports/:id/cancel`) se difiere hasta que vence el plazo; al
 * deshacer, el borrador se recupera tal cual. `undoable: false` descarta sin plazo (p. ej., un
 * borrador que solo existe en la cola sin señal).
 */
export function discardReport(options: { undoable?: boolean } = {}): void {
  const { draft, clientId } = useReportFlow.getState();
  addTurn();
  trackDialog(draft?.report.id ?? null);
  commitDiscard();
  backToStart(DISCARDED_MESSAGE);
  if (draft && options.undoable !== false && draft.report.estado === 'BORRADOR') {
    useReportFlow.setState({ discarded: { draft, clientId, until: Date.now() + DISCARD_UNDO_MS } });
    discardTimer = setTimeout(() => {
      discardTimer = null;
      commitDiscard();
    }, DISCARD_UNDO_MS);
  } else if (draft) {
    cancelOnServer(draft);
  }
  void deps.output().speak(DISCARDED_MESSAGE);
}

/** "Deshacer" del aviso de P02 (EVF.3): recupera el borrador descartado y vuelve a P04. */
export async function undoDiscard(): Promise<boolean> {
  const { discarded, zones, undoHandler } = useReportFlow.getState();
  if (!discarded || Date.now() > discarded.until) return false;
  clearDiscardTimer();
  const { draft, clientId } = discarded;
  useReportFlow.setState({
    ...INITIAL,
    zones,
    undoHandler,
    discarded: null,
    clientId,
    draft,
    phase: phaseFor(draft),
    turns: 1,
    startedAt: deps.now(),
    // Recuperado a mano: ya no se envía solo, se espera "sí" o un toque.
    userActed: true,
  });
  await speakPrompt(DISCARD_RESTORED_MESSAGE);
  return true;
}

/** Sin respuesta tras repreguntar: queda como borrador y no se envía (HU-06, criterio 6). */
export function leaveAsDraft(): void {
  const { draft } = useReportFlow.getState();
  trackDialog(draft?.report.id ?? null, true);
  backToStart(LEFT_AS_DRAFT_MESSAGE);
  void deps.output().speak(LEFT_AS_DRAFT_MESSAGE);
}

/** Cierra P05 y vuelve a P02 (con un aviso opcional, p. ej. "Reporte anulado" de FE5). */
export function finishReport(notice: string | null = null): void {
  backToStart(notice);
}

/** Marca una repregunta por silencio. */
export function noteReprompt(): void {
  useReportFlow.setState((s) => ({ reprompts: s.reprompts + 1 }));
}

/** Registra la acción de "Deshacer" de P05 (FE5). Devuelve la función para quitarla. */
export function registerUndoHandler(handler: UndoHandler): () => void {
  useReportFlow.setState({ undoHandler: handler });
  return () => {
    if (useReportFlow.getState().undoHandler === handler) {
      useReportFlow.setState({ undoHandler: null });
    }
  };
}

/** Abre P04b para elegir la zona (zona no reconocida o "Corregir" → "Cambiar zona"). */
export async function askZone(message?: string): Promise<void> {
  const { draft } = useReportFlow.getState();
  if (!draft) return;
  useReportFlow.setState({ phase: 'aclaracion', userActed: true });
  const current = currentZone();
  const question = current ? `¿Es en zona ${current.corto}, donde estás?` : '¿En qué zona?';
  await speakPrompt(message ? `${message} ${question}` : question);
}

/** Cuenta un turno del diálogo (cada comando del operario). */
export function countTurn(): void {
  addTurn();
}
