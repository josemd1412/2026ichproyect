/**
 * Emociones declaradas e inferidas (BE9; HU-12 criterios 1 y 4; RF-17; RNF-09; CU-12 flujo 1a).
 *
 * - Declarada: frases en primera persona de la transcripción ("estoy nervioso", "estoy apurado",
 *   "tengo miedo"). Una negación justo antes ("no estoy nervioso") la descarta.
 * - Inferida: `emocionInferida` del triage (BE6).
 *
 * Se guardan en `Profile.emociones` como `{ emocion, origen, en }`, de la más antigua a la más
 * reciente, con un máximo de `MAX_EMOTIONS`. BE7 lee la declarada más reciente (12 h) para adaptar
 * el tono del siguiente borrador. Solo se registra con el consentimiento `emociones` y con
 * "adaptar a mi estado de ánimo" activo; si no, no se guarda nada.
 */
import { EmotionRecord, normalizeText, type Emotion } from '@safemine/shared';
import type { PrismaClient } from '../../../db/client';
import { readConsents } from '../service';

/** Registros que se conservan por usuario (los más recientes). */
export const MAX_EMOTIONS = 50;

const SUBJECT =
  '(?:estoy|me siento|ando|me encuentro|sigo)(?: (?:muy|bien|algo|un poco|bastante|super))?';

/** Patrones sobre texto normalizado (sin tildes, minúsculas), en orden de prioridad. */
const DECLARED_PATTERNS: readonly { emocion: Emotion; pattern: RegExp }[] = [
  {
    emocion: 'miedo',
    pattern: new RegExp(
      `(?:^| )(?:tengo(?: mucho)? miedo|me da miedo|${SUBJECT} (?:asustad[oa]|con miedo|aterrad[oa]))(?= |$)`,
      'g',
    ),
  },
  {
    emocion: 'estres',
    pattern: new RegExp(
      `(?:^| )${SUBJECT} (?:nervios[oa]|estresad[oa]|tens[oa]|angustiad[oa]|preocupad[oa]|desesperad[oa])(?= |$)`,
      'g',
    ),
  },
  {
    emocion: 'apuro',
    pattern: new RegExp(
      `(?:^| )(?:tengo(?: mucha)? prisa|tengo apuro|${SUBJECT} (?:apurad[oa]|con prisa|de prisa|corto de tiempo))(?= |$)`,
      'g',
    ),
  },
  {
    emocion: 'calma',
    pattern: new RegExp(`(?:^| )${SUBJECT} (?:tranquil[oa]|calmad[oa]|sereno|serena)(?= |$)`, 'g'),
  },
];

const NEGATORS = new Set(['no', 'nunca', 'tampoco', 'ni']);

/** Emociones que la persona declara en la transcripción (sin repetir, en orden de prioridad). */
export function detectDeclaredEmotions(transcripcion: string): Emotion[] {
  const text = normalizeText(transcripcion);
  const found: Emotion[] = [];
  for (const { emocion, pattern } of DECLARED_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(0, match.index).trim().split(' ').at(-1) ?? '';
      if (!NEGATORS.has(before)) {
        found.push(emocion);
        break;
      }
    }
  }
  return found;
}

function readStored(value: unknown): EmotionRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): EmotionRecord[] => {
    if (typeof item !== 'object' || item === null) return [];
    const raw = item as Record<string, unknown>;
    const parsed = EmotionRecord.safeParse({ ...raw, origen: raw['origen'] ?? raw['fuente'] });
    return parsed.success ? [parsed.data] : [];
  });
}

export interface RecordEmotionsInput {
  userId: string;
  transcripcion: string;
  emocionInferida: Emotion | null;
  en: string;
}

/**
 * Listener de `creado`: registra las emociones declaradas y la inferida. Devuelve lo que agregó
 * (vacío si no hay consentimiento, si la adaptación está desactivada o si no hay emociones).
 */
export async function recordEmotions(
  prisma: PrismaClient,
  input: RecordEmotionsInput,
): Promise<EmotionRecord[]> {
  const nuevas: EmotionRecord[] = [
    ...detectDeclaredEmotions(input.transcripcion).map((emocion): EmotionRecord => ({
      emocion,
      origen: 'declarada',
      en: input.en,
    })),
    ...(input.emocionInferida
      ? [{ emocion: input.emocionInferida, origen: 'inferida', en: input.en } as const]
      : []),
  ];
  if (nuevas.length === 0) return [];

  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId: input.userId } });
    if (!profile || !profile.adaptarEmocion || !readConsents(profile.consentimientos).emociones) {
      return [];
    }
    const emociones = [...readStored(profile.emociones), ...nuevas].slice(-MAX_EMOTIONS);
    await tx.profile.update({ where: { userId: input.userId }, data: { emociones } });
    return nuevas;
  });
}
