/**
 * Escalamiento de alertas rojas sin acuse (CU-04 paso 5a, CU-07; RNF-05).
 *
 * Al enviarse una alerta roja se arma un temporizador de 30 s. Si vence sin acuse, `onExpire`
 * reemite la alerta y avisa a los demás supervisores conectados; si devuelve `true`, se vuelve a
 * armar (hasta `maxAttempts`). El acuse (o cualquier salida de ENVIADO) lo cancela.
 *
 * El reloj es inyectable para probarlo sin esperar 30 s reales y sin falsear los timers de
 * Socket.IO.
 */

/** Reloj mínimo: el de Node en producción, uno manual en los tests. */
export interface AlertClock {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Reloj real. Los timers no mantienen vivo el proceso (`unref`). */
export const systemClock: AlertClock = {
  setTimeout(fn, ms) {
    const handle = setTimeout(fn, ms);
    handle.unref?.();
    return handle;
  },
  clearTimeout(handle) {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

/** Espera antes de escalar una alerta roja sin acuse. */
export const ESCALATION_DELAY_MS = 30_000;

/** Veces que se reemite una alerta sin acuse antes de dejar de insistir. */
export const ESCALATION_MAX_ATTEMPTS = 3;

export interface EscalationOptions {
  clock?: AlertClock;
  delayMs?: number;
  maxAttempts?: number;
  /** Se llama al vencer el plazo; devuelve `true` si hay que seguir insistiendo. */
  onExpire: (reportId: string, intento: number) => Promise<boolean>;
  onError?: (error: unknown, reportId: string) => void;
}

export class EscalationScheduler {
  private readonly timers = new Map<string, unknown>();
  private readonly clock: AlertClock;
  /** Espera antes de escalar, en milisegundos. */
  readonly delayMs: number;
  private readonly maxAttempts: number;
  private stopped = false;

  constructor(private readonly options: EscalationOptions) {
    this.clock = options.clock ?? systemClock;
    this.delayMs = options.delayMs ?? ESCALATION_DELAY_MS;
    this.maxAttempts = options.maxAttempts ?? ESCALATION_MAX_ATTEMPTS;
  }

  /** Arma (o rearma) el temporizador de un reporte. */
  schedule(reportId: string, intento = 1): void {
    if (this.stopped) return;
    this.cancel(reportId);
    const handle = this.clock.setTimeout(() => {
      if (this.timers.get(reportId) !== handle) return;
      this.timers.delete(reportId);
      void this.fire(reportId, intento);
    }, this.delayMs);
    this.timers.set(reportId, handle);
  }

  /** Cancela el temporizador (acuse recibido, deshecho o anulado). */
  cancel(reportId: string): void {
    const handle = this.timers.get(reportId);
    if (handle === undefined) return;
    this.clock.clearTimeout(handle);
    this.timers.delete(reportId);
  }

  /** Si hay un escalamiento pendiente para el reporte. */
  isPending(reportId: string): boolean {
    return this.timers.has(reportId);
  }

  /** Cancela todo y no acepta más (al cerrar la app). */
  stop(): void {
    this.stopped = true;
    for (const id of [...this.timers.keys()]) this.cancel(id);
  }

  private async fire(reportId: string, intento: number): Promise<void> {
    try {
      const seguir = await this.options.onExpire(reportId, intento);
      if (seguir && intento < this.maxAttempts) this.schedule(reportId, intento + 1);
    } catch (error) {
      this.options.onError?.(error, reportId);
    }
  }
}
