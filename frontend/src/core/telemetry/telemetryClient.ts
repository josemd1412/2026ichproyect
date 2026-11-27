import { TelemetryEventInput } from '@safemine/shared';
import type { TelemetryStage } from '@safemine/shared';

/**
 * Cliente de telemetría *fire-and-forget* (arquitectura D14, HU-26, RNF-19).
 *
 * - Solo envía eventos que validan con `TelemetryEventInput` (esquema estricto, sin campos extra).
 * - No lleva datos personales: el único identificador es un id de sesión anónimo y aleatorio,
 *   generado en memoria en cada carga de la app.
 * - Nunca bloquea ni lanza errores hacia la UI: los fallos de red se ignoran.
 */

export interface TelemetryTrackOptions {
  reportId?: string | null;
  fallo?: boolean;
  turno?: number;
  confianza?: number | null;
  bargeIn?: boolean;
}

export interface TelemetryClient {
  readonly sessionId: string;
  /** Registra la latencia de una etapa del pipeline VUI. */
  trackLatency(etapa: TelemetryStage, latenciaMs: number, options?: TelemetryTrackOptions): void;
  /** Registra una interrupción del asistente (*barge-in*, RF-28). */
  trackBargeIn(cancelMs: number, options?: Omit<TelemetryTrackOptions, 'bargeIn'>): void;
  /** Envía de inmediato los eventos pendientes. */
  flush(): Promise<void>;
}

export interface TelemetryClientOptions {
  endpoint?: string;
  fetch?: typeof fetch;
  /** Token JWT, si hay sesión iniciada (el endpoint es de acceso "todos"). */
  getAuthToken?: () => string | null | undefined;
  /** Retraso para agrupar eventos en un solo envío. */
  batchDelayMs?: number;
  sessionId?: string;
  /** Grupo de auditoría de equidad del ASR (RNF-20). Solo en sesiones de auditoría. */
  grupoAuditoria?: string | null;
  now?: () => Date;
}

const MAX_BATCH = 100;

/** Id de sesión anónimo y aleatorio. No se deriva de ningún dato del usuario. */
export function createAnonymousSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Se usa la alternativa de abajo.
  }
  return `anon-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function createTelemetryClient(options: TelemetryClientOptions = {}): TelemetryClient {
  const endpoint = options.endpoint ?? '/api/telemetry';
  const batchDelayMs = options.batchDelayMs ?? 1000;
  const sessionId = options.sessionId ?? createAnonymousSessionId();
  const now = options.now ?? (() => new Date());
  const queue: TelemetryEventInput[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  function getFetch(): typeof fetch | null {
    if (options.fetch) return options.fetch;
    return typeof fetch === 'function' ? fetch : null;
  }

  async function send(eventos: TelemetryEventInput[]): Promise<void> {
    const doFetch = getFetch();
    if (!doFetch || eventos.length === 0) return;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = options.getAuthToken?.();
      if (token) headers.Authorization = `Bearer ${token}`;
      await doFetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ eventos }),
        keepalive: true,
      });
    } catch {
      // Fire-and-forget: la telemetría nunca afecta al operario.
    }
  }

  async function flush(): Promise<void> {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    while (queue.length > 0) {
      await send(queue.splice(0, MAX_BATCH));
    }
  }

  function enqueue(candidate: unknown): void {
    try {
      const parsed = TelemetryEventInput.safeParse(candidate);
      if (!parsed.success) return;
      queue.push(parsed.data);
      if (queue.length >= MAX_BATCH) {
        void flush();
      } else if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          void flush();
        }, batchDelayMs);
      }
    } catch {
      // Nunca se propaga un error a la UI.
    }
  }

  function build(etapa: TelemetryStage, latenciaMs: number, o: TelemetryTrackOptions = {}) {
    // Solo los campos del esquema: no hay espacio para nombre, DNI, correo ni transcripciones.
    const event: TelemetryEventInput = {
      sesionAnonima: sessionId,
      reportId: o.reportId ?? null,
      etapa,
      fallo: o.fallo ?? false,
      latenciaMs: Math.max(0, Math.round(Number.isFinite(latenciaMs) ? latenciaMs : 0)),
      turno: Math.max(0, Math.round(o.turno ?? 0)),
      confianza: o.confianza ?? null,
      grupoAuditoria: options.grupoAuditoria ?? null,
      en: now().toISOString(),
    };
    if (o.bargeIn !== undefined) event.bargeIn = o.bargeIn;
    return event;
  }

  return {
    sessionId,
    trackLatency(etapa, latenciaMs, o) {
      enqueue(build(etapa, latenciaMs, o));
    },
    trackBargeIn(cancelMs, o) {
      enqueue(build('logica', cancelMs, { ...o, bargeIn: true }));
    },
    flush: () => flush().catch(() => undefined),
  };
}

let defaultClient: TelemetryClient | null = null;

/** Cliente compartido de la app (se crea al primer uso). */
export function getTelemetry(): TelemetryClient {
  defaultClient ??= createTelemetryClient();
  return defaultClient;
}

/** Cliente que no envía nada (tests, o si el usuario desactiva la telemetría). */
export const noopTelemetry: TelemetryClient = {
  sessionId: 'noop',
  trackLatency: () => undefined,
  trackBargeIn: () => undefined,
  flush: async () => undefined,
};
