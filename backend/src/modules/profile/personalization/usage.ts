/**
 * Ritmo y horario de uso (BE9; RF-16; HU-11 criterio 3; CU-12 pasos 1 y 2).
 *
 * - `horasUso`: cuántos borradores creó el usuario en cada hora del día (hora de Perú), por ejemplo
 *   `{ "07": 3, "14": 1 }`. `peakUsageHour` da la franja de mayor uso.
 * - `palabrasPorMinuto`: promedio móvil de la velocidad de habla, medido con la transcripción y la
 *   duración del audio (`duracionAudioMs` de `DraftRequest`). FE4 la usa para ajustar el silencio
 *   antes de cerrar el micrófono.
 */
import { normalizeText } from '@safemine/shared';
import type { PrismaClient } from '../../../db/client';

/** Zona horaria de las operaciones (minas y obras en Perú, UTC−5). */
export const USAGE_TIME_ZONE = 'America/Lima';

/** Peso de la muestra nueva en el promedio móvil de palabras por minuto. */
export const WPM_SMOOTHING = 0.3;

/** Muestras fuera de este rango se descartan (audio cortado, ruido, error del cliente). */
const MIN_AUDIO_MS = 1_000;
const MIN_WPM = 30;
const MAX_WPM = 300;

const hourFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  hourCycle: 'h23',
  timeZone: USAGE_TIME_ZONE,
});

/** Hora local ("00"–"23") de un instante. */
export function usageHourKey(date: Date): string {
  return hourFormat.format(date).padStart(2, '0');
}

function readHours(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
    if (/^\d{2}$/.test(key) && typeof count === 'number' && count > 0) out[key] = count;
  }
  return out;
}

/** Franja de mayor uso (hora con más borradores); `null` sin datos. Empate: la más temprana. */
export function peakUsageHour(horasUso: unknown): string | null {
  let best: [string, number] | null = null;
  for (const entry of Object.entries(readHours(horasUso)).sort(([a], [b]) => a.localeCompare(b))) {
    if (!best || entry[1] > best[1]) best = entry;
  }
  return best?.[0] ?? null;
}

/** Suma un uso en la hora local de `en`. Devuelve la tabla actualizada. */
export async function recordUsageHour(
  prisma: PrismaClient,
  userId: string,
  en: Date,
): Promise<Record<string, number>> {
  const key = usageHourKey(en);
  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId } });
    if (!profile) return {};
    const horasUso = readHours(profile.horasUso);
    horasUso[key] = (horasUso[key] ?? 0) + 1;
    await tx.profile.update({ where: { userId }, data: { horasUso } });
    return horasUso;
  });
}

/** Palabras por minuto de una muestra; `null` si la muestra no es confiable. */
export function measureWordsPerMinute(texto: string, duracionAudioMs: number): number | null {
  if (!Number.isFinite(duracionAudioMs) || duracionAudioMs < MIN_AUDIO_MS) return null;
  const palabras = normalizeText(texto).split(' ').filter(Boolean).length;
  const wpm = palabras / (duracionAudioMs / 60_000);
  return wpm >= MIN_WPM && wpm <= MAX_WPM ? wpm : null;
}

/** Actualiza `palabrasPorMinuto` con el promedio móvil. Devuelve el valor nuevo o `null`. */
export async function recordSpeechRate(
  prisma: PrismaClient,
  userId: string,
  texto: string,
  duracionAudioMs: number,
): Promise<number | null> {
  const sample = measureWordsPerMinute(texto, duracionAudioMs);
  if (sample === null) return null;
  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId } });
    if (!profile) return null;
    const previous = profile.palabrasPorMinuto;
    const next =
      previous === null ? sample : previous * (1 - WPM_SMOOTHING) + sample * WPM_SMOOTHING;
    const palabrasPorMinuto = Math.round(next * 10) / 10;
    await tx.profile.update({ where: { userId }, data: { palabrasPorMinuto } });
    return palabrasPorMinuto;
  });
}
