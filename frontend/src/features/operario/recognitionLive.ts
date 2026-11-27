import { create } from 'zustand';
import type { RecognitionNewPayload } from '@safemine/shared';
import { pickPhrase } from '../../content/microcopy/catalog';
import { getReportFlowDeps } from './reportFlow';
import { supervisorName } from './zoneCatalog';

/**
 * Reconocimientos en vivo del operario (HU-13, HU-18 criterio 1; CU-08 paso 3): el evento
 * `recognition:new` llega al autor y se dice, se muestra y vibra doble ("Rosa reconoció tu
 * reporte. ¡Gracias por cuidar a tu equipo!"). Las insignias que P05 ya mostró no se repiten.
 */

/** Tiempo que el aviso queda en pantalla. */
export const RECOGNITION_TOAST_MS = 8000;

export interface RecognitionToastState {
  current: { id: string; texto: string } | null;
}

export const useRecognitionToast = create<RecognitionToastState>()(() => ({ current: null }));

const announced = new Set<string>();
/** Insignias que P05 ya animó (por nombre): el evento de la misma insignia no se repite. */
const badgesShown = new Set<string>();
let hideTimer: ReturnType<typeof setTimeout> | null = null;

/** P05 avisa qué insignias mostró. */
export function rememberShownBadges(names: readonly string[]): void {
  for (const name of names) badgesShown.add(name);
}

function textFor({ recognition }: RecognitionNewPayload): string | null {
  const mensaje = recognition.mensaje?.trim() || null;
  switch (recognition.tipo) {
    case 'supervisor': {
      if (mensaje) return mensaje;
      const supervisor = supervisorName() ?? 'Tu supervisor';
      return pickPhrase('reconocimientoSupervisor', { supervisor });
    }
    case 'insignia':
      if (mensaje && [...badgesShown].some((name) => mensaje.includes(name))) return null;
      return mensaje;
    default:
      return mensaje;
  }
}

/** Anuncia un `recognition:new` (una sola vez por reconocimiento). */
export function announceRecognition(payload: RecognitionNewPayload): void {
  const { id } = payload.recognition;
  if (announced.has(id)) return;
  announced.add(id);
  const texto = textFor(payload);
  if (!texto) return;

  const deps = getReportFlowDeps();
  deps.feedback.vibrate('doble');
  void deps.output().speak(texto, { interrupt: false });
  useRecognitionToast.setState({ current: { id, texto } });
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    hideTimer = null;
    if (useRecognitionToast.getState().current?.id === id) {
      useRecognitionToast.setState({ current: null });
    }
  }, RECOGNITION_TOAST_MS);
}

export function dismissRecognitionToast(): void {
  useRecognitionToast.setState({ current: null });
}

/** Tests y cierre de sesión. */
export function resetRecognitionLive(): void {
  announced.clear();
  badgesShown.clear();
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  useRecognitionToast.setState({ current: null });
}
