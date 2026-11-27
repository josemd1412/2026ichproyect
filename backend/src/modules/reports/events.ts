/**
 * Bus de eventos de dominio de los reportes (BE7). Es interno al proceso (monolito modular, D1):
 * otros módulos se suscriben desde su propio código sin editar `reports/`.
 *
 *   BE8  (alertas)        → `confirmado` / `transicion` → emitir a la sala y a la brigada.
 *   BE9  (personalización)→ `corregido` → aprender vocabulario tras 2 correcciones (CU-12).
 *   BE10 (reconocimiento) → `confirmado` → racha e insignias.
 *   BE13 (telemetría)     → `creado` → `telemetria` del triage (latencias y fallos por etapa).
 *
 * Reglas:
 * - Un listener que lanza (o cuya promesa se rechaza) se registra en el log y no rompe la petición
 *   ni a los demás listeners.
 * - Los listeners se invocan en el orden de suscripción, de forma síncrona al emitir; la promesa de
 *   `emitReportEvent` se resuelve cuando todos terminan (las rutas no la esperan).
 * - Otros nodos pueden agregar tipos de evento por *declaration merging*:
 *
 *     declare module '../reports/events' {
 *       interface ReportDomainEvents { anulado: { motivo: VoidReason } }
 *     }
 */
import type { Report, ReportState, TriageResult, ConfirmationMode } from '@safemine/shared';
import type { Report as DbReport } from '../../db/generated/client';
import type { TriageSource, TriageTelemetry } from '../triage';

/** Un campo corregido en `PATCH /reports/:id` (BE9 lo usa para aprender vocabulario). */
export interface ReportFieldChange {
  campo: 'tipo' | 'zonaId' | 'ubicacion' | 'descripcion' | 'personasAfectadas' | 'anonimo';
  anterior: string | number | boolean | null;
  nuevo: string | number | boolean | null;
  /** Para `zonaId`: nombres legibles de la zona anterior y la nueva ("Zona 3" → "Zona 4"). */
  anteriorTexto?: string | null;
  nuevoTexto?: string | null;
}

/**
 * Datos propios de cada tipo de evento. Ampliable por *declaration merging* (BE8 agrega los suyos).
 */
export interface ReportDomainEvents {
  /** Se creó un borrador con el triage (POST /reports/draft). */
  creado: {
    transcripcion: string;
    clientId: string | null;
    triage: {
      resultado: TriageResult;
      fuente: TriageSource;
      provisional: boolean;
      modoConfirmacion: ConfirmationMode;
      protocoloId: string | null;
      protocoloCodigo: string;
    };
    /** Telemetría del triage (D14, HU-26) para BE13. */
    telemetria: TriageTelemetry;
  };
  /** El autor corrigió uno o más campos del borrador (PATCH /reports/:id). */
  corregido: {
    transcripcion: string;
    cambios: ReportFieldChange[];
    modoConfirmacion: ConfirmationMode;
  };
  /** El autor confirmó el envío: BORRADOR → ENVIADO (POST /reports/:id/confirm). */
  confirmado: {
    /** Hasta cuándo se puede deshacer (RF-25). */
    deshacerHasta: string;
  };
  /** Cualquier cambio de estado hecho con `transitionReport` (incluido BORRADOR → ENVIADO). */
  transicion: {
    deEstado: ReportState;
    aEstado: ReportState;
    nota: string | null;
  };
}

export type ReportDomainEventType = keyof ReportDomainEvents;

/** Campos comunes a todos los eventos. */
export interface ReportDomainEventBase {
  reportId: string;
  /** Quién lo provocó; `null` si fue el sistema (por ejemplo, un escalamiento automático). */
  actorId: string | null;
  /** Reporte tal como lo vería la sala (anónimo → `autorId: null`, RF-27). */
  report: Report;
  /** Fila completa de la base (incluye `autorId` y `roomId`), solo para uso interno del backend. */
  row: DbReport;
  /** Momento del evento (ISO 8601). */
  en: string;
}

export type ReportDomainEvent<T extends ReportDomainEventType = ReportDomainEventType> = {
  [K in T]: ReportDomainEventBase & { type: K } & ReportDomainEvents[K];
}[T];

export type ReportEventListener<T extends ReportDomainEventType = ReportDomainEventType> = (
  event: ReportDomainEvent<T>,
) => void | Promise<void>;

/** Logger mínimo (compatible con `app.log` de Fastify / pino). */
export interface ReportEventLogger {
  error: (obj: object, msg?: string) => void;
}

interface Subscription {
  type: ReportDomainEventType | null;
  listener: ReportEventListener;
}

const subscriptions: Subscription[] = [];

const consoleLogger: ReportEventLogger = {
  error: (obj, msg) => console.error(msg ?? 'Error en un listener de reportes', obj),
};
let logger: ReportEventLogger = consoleLogger;

/** Cambia el logger de errores de los listeners (las rutas usan `app.log`). */
export function setReportEventLogger(next: ReportEventLogger | null): void {
  logger = next ?? consoleLogger;
}

/**
 * Suscribe un listener a todos los eventos, o solo a un tipo. Devuelve la función para desuscribir.
 *
 *   const off = onReportEvent((e) => { if (e.type === 'creado') … });
 *   onReportEvent('confirmado', (e) => emitToRoom(…));
 */
export function onReportEvent(listener: ReportEventListener): () => void;
export function onReportEvent<T extends ReportDomainEventType>(
  type: T,
  listener: ReportEventListener<T>,
): () => void;
export function onReportEvent(
  typeOrListener: ReportDomainEventType | ReportEventListener,
  maybeListener?: ReportEventListener,
): () => void {
  const sub: Subscription =
    typeof typeOrListener === 'function'
      ? { type: null, listener: typeOrListener }
      : { type: typeOrListener, listener: maybeListener as ReportEventListener };
  subscriptions.push(sub);
  return () => {
    const i = subscriptions.indexOf(sub);
    if (i >= 0) subscriptions.splice(i, 1);
  };
}

/** Quita todos los listeners (útil en tests). */
export function clearReportEventListeners(): void {
  subscriptions.length = 0;
}

/**
 * Publica un evento. Nunca lanza: los errores de los listeners se registran en el log.
 * La promesa se resuelve cuando todos los listeners terminaron.
 */
export function emitReportEvent(event: ReportDomainEvent): Promise<void> {
  const pending: Promise<void>[] = [];
  for (const sub of [...subscriptions]) {
    if (sub.type !== null && sub.type !== event.type) continue;
    try {
      const result = sub.listener(event);
      if (result && typeof (result as Promise<void>).then === 'function') {
        pending.push((result as Promise<void>).catch((error: unknown) => logFailure(event, error)));
      }
    } catch (error) {
      logFailure(event, error);
    }
  }
  return Promise.all(pending).then(() => undefined);
}

function logFailure(event: ReportDomainEvent, error: unknown): void {
  try {
    logger.error(
      { err: error, evento: event.type, reportId: event.reportId },
      'Falló un listener del bus de reportes; la petición sigue sin cambios.',
    );
  } catch {
    // El logger tampoco debe romper la petición.
  }
}
