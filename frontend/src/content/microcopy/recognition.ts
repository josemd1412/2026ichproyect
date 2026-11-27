/**
 * Textos del reconocimiento (nivel reflexivo de Norman; HU-11, HU-12, HU-13, HU-18; informe §8.3).
 *
 * Tono "alegre moderado" al reconocer (guía de voz §3.2): agradece sin exagerar ni infantilizar, y
 * nunca culpa ni compara (HU-13, criterio 4: sin reportes no hay reproche ni pérdida visible).
 */

// ── P05: insignia nueva (HU-13, criterio 2) ───────────────────────────────

export const BADGE_NEW_LABEL = 'Nueva insignia';

// ── P09: "Mis insignias" y "Lo que aprendí de ti" ─────────────────────────

export const BADGES_TITLE = 'Mis insignias';
export const BADGES_EMPTY = 'Tus insignias aparecerán aquí. Cada aviso suma.';
export const BADGES_LOADING = 'Cargando tus insignias…';

/**
 * Racha semanal (nunca se "pierde": es una ventana móvil de 7 días). Sin reportes no se muestra
 * nada (HU-13, criterio 4): ni cero ni reproche.
 */
export function streakLabel(racha: number): string | null {
  if (racha === 0) return null;
  return racha === 1 ? 'Esta semana: 1 reporte.' : `Esta semana: ${racha} reportes.`;
}

export function supervisorRecognitionsLabel(n: number): string {
  return n === 1 ? '1 reconocimiento de supervisión.' : `${n} reconocimientos de supervisión.`;
}

export const LEARNED_TITLE = 'Lo que aprendí de ti';
export const LEARNED_EMPTY =
  'Aún no he aprendido palabras tuyas. Cuando corrijas un término, aparecerá aquí.';
export const LEARNED_LOADING = 'Cargando lo que aprendí…';
export const LEARNED_UNAVAILABLE = 'Ahora no puedo mostrar lo aprendido. Intenta más tarde.';

export function learnedDeleteLabel(termino: string): string {
  return `Borrar "${termino}"`;
}

export function learnedDeletedMessage(termino: string): string {
  return `Listo, olvidé "${termino}".`;
}

export const EMOTIONS_TITLE = 'Mis emociones registradas';
export const EMOTIONS_DELETE_LABEL = 'Borrar mis emociones registradas';
export const EMOTIONS_DELETED = 'Listo, borré tus emociones registradas.';

export function emotionsCountLabel(n: number): string {
  if (n === 0) return 'No hay emociones registradas.';
  return n === 1 ? 'Hay 1 emoción registrada.' : `Hay ${n} emociones registradas.`;
}

// ── S03: botón "Reconocer" (HU-18, CU-08) ─────────────────────────────────

export const RECOGNIZE_LABEL = 'Reconocer';
export const RECOGNIZE_SENDING = 'Reconociendo…';
export const RECOGNIZED_LABEL = 'Reconocido';
export const RECOGNIZE_HINT = 'Agradece al operario por este reporte.';
export const RECOGNIZE_DONE = 'Listo. El operario recibirá tu reconocimiento.';
export const RECOGNIZE_ANONYMOUS_DONE = 'Listo. Le llegará aunque el reporte sea anónimo.';
export const OPERATOR_BADGES_TITLE = 'Insignias del operario';
export const OPERATOR_BADGES_EMPTY = 'Aún no tiene insignias.';

/** Estados en los que se muestra "Reconocer" (enviado o posteriores; no borrador ni anulado). */
export const RECOGNIZABLE_STATES = ['ENVIADO', 'RECIBIDO', 'EN_ATENCION', 'CERRADO'] as const;
