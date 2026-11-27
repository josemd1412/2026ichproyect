/**
 * Patrones de vibración de SafeMine (informe §2.3, RNF-02, HU-02 criterio 1).
 *
 * - `corta`: escuchando (se abre el micrófono).
 * - `doble`: enviado.
 * - `larga`: emergencia.
 *
 * La vibración es un canal redundante: nunca es la única señal de un estado.
 */
export type VibrationPattern = 'corta' | 'doble' | 'larga';

/** Duraciones en milisegundos (vibra, pausa, vibra…), según la convención de `navigator.vibrate`. */
export const VIBRATION_PATTERNS: Readonly<Record<VibrationPattern, readonly number[]>> = {
  corta: [120],
  doble: [120, 90, 120],
  larga: [900],
};

/**
 * Hace vibrar el dispositivo con el patrón indicado.
 * Devuelve `false` (sin lanzar errores) si el navegador no soporta la vibración,
 * por ejemplo Safari en iOS o un navegador de escritorio.
 */
export function vibrate(pattern: VibrationPattern): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate([...VIBRATION_PATTERNS[pattern]]);
  } catch {
    return false;
  }
}

/** Detiene cualquier vibración en curso (sin error si no hay soporte). */
export function stopVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Sin soporte: no hay nada que detener.
  }
}
