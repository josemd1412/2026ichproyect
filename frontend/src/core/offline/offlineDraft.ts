import { classifyByRules } from '@safemine/shared';
import type { DraftResponse, EmergencyRequest, EmergencyResponse, Report } from '@safemine/shared';
import { api } from '../api';
import { useSessionStore } from '../store/sessionStore';
import { OFFLINE_EMERGENCY_HINT, OFFLINE_SAVED_MESSAGE, offlineProtocol } from './copy';
import { getOfflineQueue, isOfflineFailure, useOfflineQueueStore } from './queue';

/** Zona conocida por el cliente (la misma forma que `ZoneOption` de `reportFlow`). */
export interface OfflineZone {
  id: string;
  corto: string;
}

export interface OfflineZoneHints {
  /** Zona de la sala del operario. */
  actual?: OfflineZone | null;
  /** "3" → la zona conocida con ese nombre. */
  resolve?: (corto: string) => OfflineZone | null;
}

export interface DraftBody {
  texto: string;
  clientId: string;
  zonaActual: string | null;
}

/** `zonaId` de relleno cuando no se conoce ninguna zona (no se envía: la cola manda `zonaActual`). */
export const OFFLINE_NO_ZONE_ID = 'sin-zona';

function browserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** `true` si el reporte de ese `clientId` está guardado en la cola, esperando la señal. */
export function isQueuedOffline(clientId: string | null | undefined): boolean {
  if (!clientId) return false;
  return useOfflineQueueStore.getState().items.some((i) => i.clientId === clientId);
}

/**
 * Sin red: clasifica con reglas (BE4), guarda en la cola y devuelve un `DraftResponse` local para
 * que P04 muestre el semáforo con "Clasificación provisional" y "Pendiente de envío" (HU-10, 2).
 * La confirmación es `explicita` para que el flujo se detenga en P04: allí solo queda "Listo".
 */
export async function queueOfflineDraft(
  body: DraftBody,
  hints: OfflineZoneHints = {},
): Promise<DraftResponse> {
  const rules = classifyByRules(body.texto);
  await getOfflineQueue().enqueue({
    clientId: body.clientId,
    tipo: rules.esEmergencia ? 'emergencia' : 'reporte',
    texto: body.texto,
    zonaActual: body.zonaActual,
  });

  // Zona: la dicha si el cliente la conoce; si no, la de la sala. Una zona dicha que el cliente
  // no conoce va como lugar (el servidor la resuelve al sincronizar con el texto completo).
  const actual = hints.actual ?? null;
  const said = rules.zona ? (hints.resolve?.(rules.zona) ?? null) : null;
  const zone = said ?? (rules.zona ? null : actual);
  const ubicacion =
    rules.zona && !said
      ? [`zona ${rules.zona}`, rules.ubicacion].filter(Boolean).join(', ')
      : rules.ubicacion;

  const { provisional: _p, fuente: _f, ...triage } = rules;
  const report: Report = {
    id: body.clientId,
    autorId: useSessionStore.getState().user?.id ?? null,
    zonaId: zone?.id ?? actual?.id ?? body.zonaActual ?? OFFLINE_NO_ZONE_ID,
    tipo: rules.tipo,
    ubicacion,
    descripcion: rules.descripcion,
    transcripcion: body.texto,
    personasAfectadas: rules.personasAfectadas,
    severidadIA: rules.severidad,
    severidadFinal: null,
    confianza: rules.confianza,
    emergencia: rules.esEmergencia,
    anonimo: false,
    provisional: true,
    estado: 'BORRADOR',
    protocoloId: null,
    creadoEn: new Date().toISOString(),
  };
  return {
    report,
    triage: {
      ...triage,
      zona: zone?.corto ?? null,
      ubicacion,
      faltantes: triage.faltantes.filter((f) => f !== 'zona'),
    },
    protocolo: offlineProtocol(rules.tipo),
    mensaje: rules.esEmergencia
      ? `${OFFLINE_SAVED_MESSAGE} ${OFFLINE_EMERGENCY_HINT}`
      : OFFLINE_SAVED_MESSAGE,
    confirmacion: 'explicita',
    provisional: true,
  };
}

/**
 * `POST /api/reports/draft` con respaldo offline: si el navegador está sin red o el `fetch` falla
 * (`sin_conexion`), encola y devuelve el borrador local. Cualquier otro fallo se propaga.
 */
export async function draftOrQueue(
  body: DraftBody,
  hints: OfflineZoneHints = {},
): Promise<DraftResponse> {
  if (browserOffline()) return queueOfflineDraft(body, hints);
  try {
    return await api.call('createDraft', { body });
  } catch (failure) {
    if (isOfflineFailure(failure)) return queueOfflineDraft(body, hints);
    throw failure;
  }
}

/**
 * `POST /api/reports/emergency` con respaldo offline (para P06, FE5): sin red, la emergencia se
 * encola con máxima prioridad y devuelve `null` (mostrar "Busca a tu supervisor o usa la radio").
 */
export async function emergencyOrQueue(
  body: EmergencyRequest,
  clientId: string,
): Promise<EmergencyResponse | null> {
  const queue = () =>
    getOfflineQueue()
      .enqueue({
        clientId,
        tipo: 'emergencia',
        texto: body.texto ?? '',
        zonaActual: body.zonaActual ?? null,
      })
      .then(() => null);
  if (browserOffline()) return queue();
  try {
    return await api.call('emergency', { body });
  } catch (failure) {
    if (isOfflineFailure(failure)) return queue();
    throw failure;
  }
}
