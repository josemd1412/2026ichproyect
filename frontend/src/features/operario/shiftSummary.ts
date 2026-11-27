import { api } from '../../core/api';
import { logout, useSessionStore } from '../../core/store';
import { restoreSpeechPace } from './emotionPacing';
import { resetHelpFlow } from './P08helpState';
import { resetRecognitionLive } from './recognitionLive';
import { getReportFlowDeps } from './reportFlow';

/**
 * Cierre del turno (HU-13, criterio 3; nivel reflexivo de Norman): al cerrar sesión se lee el
 * resumen de `GET /api/me/shift-summary` ("Hoy tus 2 reportes ayudaron a cerrar 1 riesgo."). Solo
 * si hubo reportes o reconocimientos: sin datos no se dice nada (HU-13, criterio 4: nunca culpa).
 */

/** Plazo máximo para pedir el resumen: cerrar sesión no debe quedarse esperando a la red. */
export const SHIFT_SUMMARY_TIMEOUT_MS = 2500;

/** Frase del resumen del turno, o `null` si no hubo actividad o no hay red. */
export async function fetchShiftSummary(): Promise<string | null> {
  if (useSessionStore.getState().user?.rol !== 'operario') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SHIFT_SUMMARY_TIMEOUT_MS);
  try {
    const summary = await api.call('shiftSummary', { signal: controller.signal });
    return summary.reportes > 0 || summary.reconocimientos > 0 ? summary.mensaje : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Cierra la sesión y lee el resumen del turno si hay datos. Devuelve la frase leída. */
export async function closeShift(): Promise<string | null> {
  const summary = await fetchShiftSummary();
  restoreSpeechPace();
  logout(); // detiene la voz: el resumen se dice después
  resetHelpFlow();
  resetRecognitionLive();
  if (summary) void getReportFlowDeps().output().speak(summary);
  return summary;
}
