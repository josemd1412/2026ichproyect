/**
 * Bloqueo temporal del PIN por usuario (HU-01, criterio 3): tras 3 PIN incorrectos seguidos, el
 * ingreso con PIN de ese usuario queda en pausa 1 minuto. Mientras tanto se ofrece el QR.
 *
 * Complementa al *rate limit* por IP de `/auth/*` (RNF-07): el *rate limit* frena el abuso desde
 * un mismo equipo y este bloqueo protege la cuenta aunque los intentos vengan de varios equipos.
 * Vive en memoria (monolito de un solo proceso, D1); al reiniciar el servidor se olvida.
 */

export const MAX_PIN_FAILURES = 3;
export const PIN_LOCK_MS = 60_000;

export type ThrottleStatus =
  | { locked: false; remaining: number }
  | { locked: true; lockedUntil: number; retryAfterMs: number };

export interface LoginThrottle {
  /** Estado actual del usuario, sin modificarlo. */
  status(key: string): ThrottleStatus;
  /** Registra un PIN incorrecto. Al llegar al máximo, bloquea y devuelve `locked: true`. */
  fail(key: string): ThrottleStatus;
  /** Limpia los fallos (login correcto, por PIN o por QR). */
  reset(key: string): void;
}

export interface LoginThrottleOptions {
  maxFailures?: number;
  lockMs?: number;
  /** Reloj inyectable para los tests. */
  now?: () => number;
}

interface Entry {
  failures: number;
  lockedUntil: number | null;
}

/** Normaliza el código del fotocheck para que `op001` y `OP001` cuenten como el mismo usuario. */
export function throttleKey(userId: string): string {
  return userId.trim().toUpperCase();
}

export function createLoginThrottle(options: LoginThrottleOptions = {}): LoginThrottle {
  const { maxFailures = MAX_PIN_FAILURES, lockMs = PIN_LOCK_MS, now = Date.now } = options;
  const entries = new Map<string, Entry>();

  function current(key: string): Entry | undefined {
    const entry = entries.get(key);
    // Un bloqueo vencido se descarta: el usuario vuelve a tener todos sus intentos.
    if (entry && entry.lockedUntil !== null && entry.lockedUntil <= now()) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  }

  function toStatus(entry: Entry | undefined): ThrottleStatus {
    if (entry?.lockedUntil != null) {
      return {
        locked: true,
        lockedUntil: entry.lockedUntil,
        retryAfterMs: Math.max(0, entry.lockedUntil - now()),
      };
    }
    return { locked: false, remaining: maxFailures - (entry?.failures ?? 0) };
  }

  return {
    status(key) {
      return toStatus(current(key));
    },
    fail(key) {
      const entry = current(key) ?? { failures: 0, lockedUntil: null };
      if (entry.lockedUntil === null) {
        entry.failures += 1;
        if (entry.failures >= maxFailures) entry.lockedUntil = now() + lockMs;
      }
      entries.set(key, entry);
      return toStatus(entry);
    },
    reset(key) {
      entries.delete(key);
    },
  };
}
