/**
 * Lógica pura del catálogo de protocolos (RAG ligero, arquitectura D13; guía de voz §2.1).
 *
 * Los protocolos nunca los genera el LLM: se recuperan del catálogo aprobado por HSE, se elige el
 * más pertinente por coincidencia de palabras clave con la transcripción y se citan por su código
 * (HU-05, RF-07). Este archivo no toca la base de datos, así que se prueba sin Prisma.
 *
 * Convención de las palabras clave: la última línea de `detalle` empieza con `Palabras clave:` y
 * lista términos separados por comas (pueden ser frases, por ejemplo "carga suspendida").
 */
import type { Protocol, RiskType } from '@safemine/shared';

/** Como máximo se leen 3 pasos inmediatos (HU-05, criterio 1). */
export const MAX_IMMEDIATE_STEPS = 3;

/** Las frases para TTS tienen como máximo 12 palabras (guía de voz §3.3). */
export const MAX_WORDS_PER_STEP = 12;

/** Código del protocolo genérico que se usa cuando el catálogo no tiene uno para el tipo. */
export const GENERIC_PROTOCOL_CODE = 'P-GEN-00';

/** Instrucción genérica de HU-05 (criterio 2). */
export const GENERIC_INSTRUCTION = 'Aléjate del peligro y espera al supervisor.';

const KEYWORDS_PREFIX = 'palabras clave:';

/**
 * Protocolo genérico (no vive en la base). Su `id` es el mismo código: quien guarde un reporte debe
 * usar `isGenericProtocol` para no enlazarlo como `protocoloId`.
 */
export function genericProtocol(tipo: RiskType = 'otro'): Protocol {
  return {
    id: GENERIC_PROTOCOL_CODE,
    codigo: GENERIC_PROTOCOL_CODE,
    tipo,
    titulo: 'Instrucción general de seguridad',
    pasosInmediatos: [GENERIC_INSTRUCTION],
    detalle:
      'No hay un protocolo del catálogo para este riesgo. Mantén distancia, avisa a tus compañeros y espera las indicaciones del supervisor.',
    activo: true,
  };
}

export function isGenericProtocol(protocol: Pick<Protocol, 'codigo'>): boolean {
  return protocol.codigo === GENERIC_PROTOCOL_CODE;
}

/** Minúsculas, sin tildes ni signos: "¡Hay DIÉSEL!" → "hay diesel". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(text: string): string[] {
  const n = normalize(text);
  return n === '' ? [] : n.split(' ');
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Palabras clave declaradas en la línea `Palabras clave:` de `detalle`, ya normalizadas. */
export function extractKeywords(detalle: string): string[] {
  const line = detalle
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.toLowerCase().startsWith(KEYWORDS_PREFIX));
  if (!line) return [];
  return line
    .slice(KEYWORDS_PREFIX.length)
    .split(',')
    .map((k) => normalize(k))
    .filter(Boolean);
}

/** Un token del texto coincide si es igual a la palabra o, con ≥ 4 letras, la extiende ("cable" → "cables"). */
function tokenMatches(textToken: string, keywordToken: string): boolean {
  return (
    textToken === keywordToken || (keywordToken.length >= 4 && textToken.startsWith(keywordToken))
  );
}

/** ¿Aparece la frase clave (secuencia de palabras) en el texto? */
function containsPhrase(textTokens: string[], keyword: string): boolean {
  const kw = keyword.split(' ');
  for (let i = 0; i + kw.length <= textTokens.length; i++) {
    if (kw.every((k, j) => tokenMatches(textTokens[i + j]!, k))) return true;
  }
  return false;
}

/**
 * Puntaje de pertinencia: cada palabra clave encontrada suma tantos puntos como palabras tenga
 * (una frase pesa más que una palabra suelta). Las palabras largas del título suman 1 punto.
 */
export function scoreProtocol(
  protocol: Pick<Protocol, 'titulo' | 'detalle'>,
  text: string,
): number {
  const textTokens = tokens(text);
  if (textTokens.length === 0) return 0;
  let score = 0;
  for (const keyword of extractKeywords(protocol.detalle)) {
    if (containsPhrase(textTokens, keyword)) score += keyword.split(' ').length * 2;
  }
  const titleWords = new Set(tokens(protocol.titulo).filter((w) => w.length >= 5));
  for (const word of titleWords) {
    if (textTokens.some((t) => tokenMatches(t, word))) score += 1;
  }
  return score;
}

/**
 * Elige el protocolo más pertinente entre los candidatos (ya filtrados por tipo y activos).
 * Si hay empate o no hay texto, gana el de código menor (los `-01` son los más generales del tipo).
 * Devuelve `null` si no hay candidatos.
 */
export function pickBestProtocol<P extends Pick<Protocol, 'codigo' | 'titulo' | 'detalle'>>(
  candidates: readonly P[],
  text?: string,
): P | null {
  let best: P | null = null;
  let bestScore = -1;
  for (const p of [...candidates].sort((a, b) => a.codigo.localeCompare(b.codigo))) {
    const score = text ? scoreProtocol(p, text) : 0;
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

function sentence(step: string): string {
  const s = step.trim();
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLocaleLowerCase('es') + s.slice(1);
}

/**
 * Cita para TTS (HU-05, criterios 1 y 4): "Según el protocolo P-DER-01: aléjate…. Señaliza…."
 * Incluye como máximo 3 pasos inmediatos.
 */
export function formatCitation(protocol: Pick<Protocol, 'codigo' | 'pasosInmediatos'>): string {
  const steps = protocol.pasosInmediatos.slice(0, MAX_IMMEDIATE_STEPS).map(sentence);
  if (steps.length === 0) steps.push(GENERIC_INSTRUCTION);
  steps[0] = lowerFirst(steps[0]!);
  return `Según el protocolo ${protocol.codigo}: ${steps.join(' ')}`;
}

/**
 * Pasos restantes para "más detalles" (HU-05, criterio 3; revelación progresiva, guía de voz §5):
 * el `detalle` sin la línea de palabras clave.
 */
export function formatDetail(protocol: Pick<Protocol, 'detalle'>): string {
  return protocol.detalle
    .split('\n')
    .filter((l) => !l.trim().toLowerCase().startsWith(KEYWORDS_PREFIX))
    .join('\n')
    .trim();
}
