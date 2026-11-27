/**
 * Vocabulario aprendido (BE9; HU-11 criterios 1, 2 y 4; RF-16; CU-12).
 *
 * Regla de aprendizaje: cuando el mismo par "término mal transcrito → forma correcta" aparece en
 * correcciones de **2 reportes distintos** del mismo usuario, la forma correcta se guarda como
 * `VocabTerm` personal (`profileId = userId`). Solo si el usuario dio el consentimiento `vocabulario`.
 *
 * Cómo se guarda el término (sin cambiar el esquema de B4):
 * - `termino`: la forma correcta, normalizada ("chute"). Es lo que el usuario enseñó.
 * - `normalizado`: el tipo de riesgo del reporte si se conoce (por ejemplo, `derrame`); si no, la
 *   misma forma normalizada. Con el tipo, BE7 lo envía al triage (prompt del LLM y reglas de BE4).
 * - `frecuencia`: en cuántos reportes distintos se corrigió ese par.
 * Las formas mal transcritas se pueden reconstruir desde las notas de corrección (`ReportEvent`).
 *
 * Los pares salen de dos fuentes, sobre texto normalizado (minúsculas, sin tildes):
 * 1. La diferencia entre el valor anterior y el nuevo de `descripcion` o `ubicacion`
 *    ("derrame en el chut" → "derrame en el chute" da "chut → chute").
 * 2. Palabras nuevas de la corrección que se parecen a una palabra de la transcripción
 *    (para cuando el LLM reescribió la descripción y la diferencia directa no sirve).
 * Solo cuentan los cambios parecidos (distancia de edición) para no aprender reescrituras completas.
 */
import {
  RISK_TYPES,
  normalizeText,
  type RiskType,
  type VocabTerm,
  type VocabularyTerm,
} from '@safemine/shared';
import type { PrismaClient } from '../../../db/client';
import type { VocabTerm as DbVocabTerm } from '../../../db/generated/client';
import { parseReportEventNote, type ReportFieldChange } from '../../reports';
import { readConsents } from '../service';

/** Correcciones del mismo par (en reportes distintos) para aprender el término (HU-11, criterio 1). */
export const LEARN_THRESHOLD = 2;

/** Campos de texto libre de los que se aprende vocabulario. */
const TEXT_FIELDS: ReadonlySet<ReportFieldChange['campo']> = new Set(['descripcion', 'ubicacion']);

/** Máximo de palabras de cada lado del par (un término, no una frase entera). */
const MAX_SPAN_WORDS = 3;

/** Similitud mínima (1 − distancia / largo) para tratar el cambio como error de transcripción. */
const MIN_SIMILARITY = 0.4;

const RISK_TYPE_SET: ReadonlySet<string> = new Set(RISK_TYPES);

/** Un par aprendible: lo que se transcribió mal y su forma correcta, ya normalizados. */
export interface CorrectionPair {
  anterior: string;
  nuevo: string;
}

function words(text: string): string[] {
  const normal = normalizeText(text);
  return normal ? normal.split(' ') : [];
}

/** Distancia de Levenshtein (texto corto: términos de 1 a 3 palabras). */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = curr;
  }
  return prev[b.length]!;
}

function similarity(a: string, b: string): number {
  const len = Math.max(a.length, b.length);
  return len === 0 ? 1 : 1 - editDistance(a, b) / len;
}

function isLearnable(pair: CorrectionPair): boolean {
  return (
    pair.anterior !== pair.nuevo &&
    pair.nuevo.replace(/ /g, '').length >= 3 &&
    similarity(pair.anterior, pair.nuevo) >= MIN_SIMILARITY
  );
}

/** Tramo distinto entre dos textos (sin el prefijo ni el sufijo comunes). */
function diffSpan(before: string[], after: string[]): CorrectionPair | null {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let endB = before.length;
  let endA = after.length;
  while (endB > start && endA > start && before[endB - 1] === after[endA - 1]) {
    endB--;
    endA--;
  }
  const a = before.slice(start, endB);
  const b = after.slice(start, endA);
  if (a.length === 0 || b.length === 0 || a.length > MAX_SPAN_WORDS || b.length > MAX_SPAN_WORDS) {
    return null;
  }
  return { anterior: a.join(' '), nuevo: b.join(' ') };
}

/**
 * Pares aprendibles de un cambio de texto: la diferencia directa y, además, las palabras nuevas
 * que se parecen a una palabra de la transcripción.
 */
export function extractPairs(
  change: Pick<ReportFieldChange, 'campo' | 'anterior' | 'nuevo'>,
  transcripcion: string,
): CorrectionPair[] {
  if (!TEXT_FIELDS.has(change.campo) || typeof change.nuevo !== 'string') return [];
  const before = typeof change.anterior === 'string' ? words(change.anterior) : [];
  const after = words(change.nuevo);
  const found = new Map<string, CorrectionPair>();
  const add = (pair: CorrectionPair | null) => {
    if (pair && isLearnable(pair)) found.set(`${pair.anterior}→${pair.nuevo}`, pair);
  };

  add(diffSpan(before, after));

  // Términos de la transcripción corregidos en la descripción.
  const spoken = new Set(words(transcripcion));
  const previous = new Set(before);
  for (const word of new Set(after)) {
    if (word.length < 3 || spoken.has(word) || previous.has(word)) continue;
    let best: { word: string; score: number } | null = null;
    for (const heard of spoken) {
      if (heard.length < 2) continue;
      const score = similarity(heard, word);
      if (score >= 0.5 && (!best || score > best.score)) best = { word: heard, score };
    }
    if (best) add({ anterior: best.word, nuevo: word });
  }
  return [...found.values()];
}

function pairKey(pair: CorrectionPair): string {
  return `${pair.anterior}→${pair.nuevo}`;
}

/** Tipo de riesgo útil para el vocabulario (`otro` no aporta al triage). */
export function knownRiskType(value: string | null | undefined): Exclude<RiskType, 'otro'> | null {
  return value && value !== 'otro' && RISK_TYPE_SET.has(value)
    ? (value as Exclude<RiskType, 'otro'>)
    : null;
}

/**
 * Cuenta, en el historial de correcciones del usuario, en cuántos reportes distintos aparece cada
 * par. Lee las notas `{"accion":"correccion",…}` que BE7 guarda en `ReportEvent`.
 */
export async function countCorrectionPairs(
  prisma: PrismaClient,
  userId: string,
): Promise<Map<string, Set<string>>> {
  const events = await prisma.reportEvent.findMany({
    where: {
      actorId: userId,
      deEstado: 'BORRADOR',
      aEstado: 'BORRADOR',
      nota: { contains: '"accion":"correccion"' },
    },
    select: { reportId: true, nota: true, report: { select: { transcripcion: true } } },
  });
  const counts = new Map<string, Set<string>>();
  for (const event of events) {
    const note = parseReportEventNote(event.nota);
    if (!note || note.accion !== 'correccion') continue;
    const change = note as unknown as ReportFieldChange;
    for (const pair of extractPairs(change, event.report.transcripcion)) {
      const key = pairKey(pair);
      const reports = counts.get(key) ?? new Set<string>();
      reports.add(event.reportId);
      counts.set(key, reports);
    }
  }
  return counts;
}

export interface LearnFromCorrectionInput {
  userId: string;
  transcripcion: string;
  cambios: readonly ReportFieldChange[];
  /** Tipo del reporte tras la corrección (si se conoce, se guarda en `normalizado`). */
  tipo: string | null;
}

/**
 * Listener de `corregido`: aprende los pares que ya llegaron al umbral. Devuelve los términos
 * creados o actualizados (vacío si no hay consentimiento o nada llegó al umbral).
 */
export async function learnFromCorrection(
  prisma: PrismaClient,
  input: LearnFromCorrectionInput,
): Promise<DbVocabTerm[]> {
  const pairs = new Map<string, CorrectionPair>();
  for (const change of input.cambios) {
    for (const pair of extractPairs(change, input.transcripcion)) pairs.set(pairKey(pair), pair);
  }
  if (pairs.size === 0) return [];

  const profile = await prisma.profile.findUnique({ where: { userId: input.userId } });
  if (!profile || !readConsents(profile.consentimientos).vocabulario) return [];

  const counts = await countCorrectionPairs(prisma, input.userId);
  const tipo = knownRiskType(input.tipo);
  const learned: DbVocabTerm[] = [];
  for (const [key, pair] of pairs) {
    const frecuencia = counts.get(key)?.size ?? 0;
    if (frecuencia < LEARN_THRESHOLD) continue;
    const existing = await prisma.vocabTerm.findUnique({
      where: { profileId_termino: { profileId: input.userId, termino: pair.nuevo } },
    });
    const normalizado = tipo ?? knownRiskType(existing?.normalizado) ?? pair.nuevo;
    learned.push(
      existing
        ? await prisma.vocabTerm.update({
            where: { id: existing.id },
            data: { frecuencia: Math.max(existing.frecuencia, frecuencia), normalizado },
          })
        : await prisma.vocabTerm.create({
            data: { profileId: input.userId, termino: pair.nuevo, normalizado, frecuencia },
          }),
    );
  }
  return learned;
}

// ── Contexto para el triage y el STT (HU-11, criterio 2) ────────────────────

export interface VocabularyContext {
  /** Vocabulario del área con tipo de riesgo (para el prompt del LLM y las reglas de BE4). */
  vocabularioArea: VocabularyTerm[];
  /** Vocabulario personal con tipo de riesgo; vacío sin consentimiento `vocabulario`. */
  vocabularioUsuario: VocabularyTerm[];
  /** Todos los términos (con o sin tipo), como pistas para el reconocimiento de voz. */
  pistasStt: string[];
}

function toTriageTerms(rows: readonly DbVocabTerm[]): VocabularyTerm[] {
  return rows.flatMap((row) => {
    const tipo = knownRiskType(row.normalizado);
    return tipo ? [{ termino: row.termino, tipo }] : [];
  });
}

/**
 * Vocabulario del área y personal de un usuario. Usa la misma regla que `buildDraftContext` de BE7
 * (el personal solo con consentimiento), que es quien lo pasa al triage en cada borrador.
 */
export async function getVocabularyContext(
  prisma: PrismaClient,
  userId: string,
): Promise<VocabularyContext> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { perfil: true } });
  if (!user) return { vocabularioArea: [], vocabularioUsuario: [], pistasStt: [] };
  const consent = readConsents(user.perfil?.consentimientos).vocabulario;
  const [area, personal] = await Promise.all([
    user.areaId ? prisma.vocabTerm.findMany({ where: { areaId: user.areaId } }) : [],
    consent
      ? prisma.vocabTerm.findMany({ where: { profileId: userId }, orderBy: { termino: 'asc' } })
      : [],
  ]);
  return {
    vocabularioArea: toTriageTerms(area),
    vocabularioUsuario: toTriageTerms(personal),
    pistasStt: [...new Set([...area, ...personal].map((row) => row.termino))],
  };
}

// ── "Lo que aprendí de ti" (HU-11, criterio 4) ──────────────────────────────

export function toApiVocabTerm(row: DbVocabTerm): VocabTerm {
  return {
    id: row.id,
    termino: row.termino,
    normalizado: row.normalizado,
    frecuencia: row.frecuencia,
    areaId: row.areaId,
  };
}

/** Términos personales del usuario (se muestran aunque haya retirado el consentimiento). */
export async function listPersonalVocab(
  prisma: PrismaClient,
  userId: string,
): Promise<VocabTerm[]> {
  const rows = await prisma.vocabTerm.findMany({
    where: { profileId: userId },
    orderBy: [{ frecuencia: 'desc' }, { termino: 'asc' }],
  });
  return rows.map(toApiVocabTerm);
}

/** Borra un término personal propio. Devuelve `false` si no existe o es de otra persona o del área. */
export async function deletePersonalVocab(
  prisma: PrismaClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const { count } = await prisma.vocabTerm.deleteMany({ where: { id, profileId: userId } });
  return count === 1;
}
