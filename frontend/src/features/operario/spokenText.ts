import { useSyncExternalStore } from 'react';
import { getSpeechOutput } from '../../core/voice';

/**
 * Última frase del asistente, para mostrarla también como texto (hipoacusia, RNF-02; HU-06
 * criterio 1). Se suscribe al evento `texto` de `SpeechOutput` al cargar el módulo, así P02
 * muestra el saludo que P01 dijo justo antes de navegar.
 */
export interface SpokenText {
  texto: string;
  /** `true` si no sonó (modo silencio o sin TTS): solo se muestra. */
  silencio: boolean;
}

let last: SpokenText | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

getSpeechOutput().subscribe((event) => {
  if (event.type !== 'texto' || event.texto.trim().length === 0) return;
  last = { texto: event.texto, silencio: event.silencio };
  notify();
});

export function getLastSpokenText(): SpokenText | null {
  return last;
}

/** Olvida la última frase (al cerrar sesión o en tests). */
export function resetSpokenText(): void {
  last = null;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Última frase dicha (o solo mostrada) por el asistente. */
export function useSpokenText(): SpokenText | null {
  return useSyncExternalStore(subscribe, getLastSpokenText, getLastSpokenText);
}
