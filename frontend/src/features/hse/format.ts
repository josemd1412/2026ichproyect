import type { TelemetryStage } from '@safemine/shared';

/** Formatos de número y fecha de H01, en español de Perú. */

const integer = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });

/** Texto para un valor que no se puede calcular (sin datos en el rango). */
export const NO_VALUE = 'Sin datos';

export function formatInt(value: number): string {
  return integer.format(value);
}

export function formatDecimal(value: number): string {
  return oneDecimal.format(value);
}

/** Porcentaje 0–100 con un decimal (`87,5 %`). */
export function formatPercent(value: number | null): string {
  return value === null ? NO_VALUE : `${oneDecimal.format(value)} %`;
}

/** Segundos legibles: `45 s` o `2 min 5 s`. */
export function formatSeconds(value: number | null): string {
  if (value === null) return NO_VALUE;
  const total = Math.round(value);
  if (total < 60) return `${total} s`;
  const min = Math.floor(total / 60);
  const s = total % 60;
  return s ? `${min} min ${s} s` : `${min} min`;
}

/** Minutos legibles: `35 min` o `2 h 10 min`. */
export function formatMinutes(value: number | null): string {
  if (value === null) return NO_VALUE;
  const total = Math.round(value);
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const min = total % 60;
  return min ? `${h} h ${min} min` : `${h} h`;
}

/** Milisegundos legibles: `850 ms` o `1,2 s`. */
export function formatMs(value: number | null): string {
  if (value === null) return NO_VALUE;
  return value < 1000 ? `${Math.round(value)} ms` : `${oneDecimal.format(value / 1000)} s`;
}

const dayFormat = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const longDayFormat = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** `2026-11-05` → `5 nov`. */
export function formatDay(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00.000Z`)).replace('.', '');
}

/** `2026-11-05` → `5 de noviembre de 2026`. */
export function formatLongDay(day: string): string {
  return longDayFormat.format(new Date(`${day}T00:00:00.000Z`));
}

export const STAGE_LABELS: Record<TelemetryStage, string> = {
  asr: 'Reconocimiento de voz (ASR)',
  llm: 'Clasificación con IA (LLM)',
  logica: 'Lógica del diálogo',
};
