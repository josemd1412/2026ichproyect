/**
 * Auditoría de *microcopy* (RNF-10; guía de voz §3.3; Shneiderman, Lección 5).
 *
 * Revisa una frase del asistente o un texto de la interfaz y devuelve los problemas encontrados:
 * - palabras prohibidas ("error", "inválido", "fatal");
 * - frases enteras en MAYÚSCULAS (salvo las etiquetas de estado del semáforo y "EMERGENCIA");
 * - oraciones de más de 12 palabras.
 */

export const MAX_WORDS_PER_SENTENCE = 12;

/** Palabras que culpan o asustan (RNF-10). Se comparan sin tildes y en minúsculas. */
export const FORBIDDEN_WORDS = ['error', 'errores', 'invalido', 'invalida', 'fatal', 'fatales'];

/** Etiquetas de estado que sí van en mayúsculas (HU-04, HU-07). */
export const ALLOWED_UPPERCASE = ['PELIGRO', 'PRECAUCIÓN', 'CONTROLADO', 'EMERGENCIA'];

/** Valores de ejemplo para completar plantillas antes de contar palabras. */
const SAMPLE_VARS: Record<string, string> = {
  supervisor: 'Rosa Huamán',
  insignia: 'Ojo de halcón',
  n: '3',
  nombre: 'Juan',
};

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Completa los marcadores `{x}` con valores de ejemplo. */
export function withSampleValues(text: string): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => SAMPLE_VARS[key] ?? 'Zona 3');
}

/** Divide un texto en oraciones (por `.`, `?`, `!` o `…`, con comillas de cierre opcionales). */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…]["»”]?)\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Palabras de una oración (sin signos sueltos). */
export function countWords(sentence: string): number {
  return sentence.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, '');
  return (
    letters.length >= 2 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()
  );
}

/** Problemas de una frase. Lista vacía: la frase cumple. */
export function auditPhrase(raw: string): string[] {
  const text = withSampleValues(raw).trim();
  if (!text) return [];
  const issues: string[] = [];

  const words = fold(text).split(/[^\p{L}\p{N}]+/u);
  for (const word of FORBIDDEN_WORDS) {
    if (words.includes(word)) issues.push(`usa la palabra prohibida "${word}"`);
  }

  const stripped = text.replace(/[^\p{L}\s]/gu, ' ').trim();
  const tokens = stripped.split(/\s+/).filter(Boolean);
  const allowed = ALLOWED_UPPERCASE.includes(stripped.replace(/\s+/g, ' '));
  // Frase entera en mayúsculas: 2+ palabras, o una sola palabra larga que no es etiqueta de estado.
  if (!allowed && isAllCaps(stripped) && (tokens.length >= 2 || stripped.length >= 5)) {
    issues.push('está entera en MAYÚSCULAS');
  }

  for (const sentence of splitSentences(text)) {
    const n = countWords(sentence);
    if (n > MAX_WORDS_PER_SENTENCE) issues.push(`oración de ${n} palabras: "${sentence}"`);
  }
  return issues;
}

/**
 * Recorre un módulo (o cualquier valor) y devuelve todos sus textos: cadenas, listas y objetos
 * anidados. Las funciones no se recorren (se auditan llamándolas con datos de ejemplo).
 */
export function collectStrings(value: unknown, path = '', out: Array<[string, string]> = []) {
  if (typeof value === 'string') {
    out.push([path, value]);
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => collectStrings(item, `${path}[${i}]`, out));
  } else if (value && typeof value === 'object' && !(value instanceof RegExp)) {
    for (const [key, item] of Object.entries(value)) {
      collectStrings(item, path ? `${path}.${key}` : key, out);
    }
  }
  return out;
}
