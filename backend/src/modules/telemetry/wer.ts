/**
 * *Word Error Rate* (WER) para la auditoría de equidad del ASR (RNF-20, HU-26 criterio 3).
 *
 *   WER = (sustituciones + borrados + inserciones) / palabras de la referencia
 *
 * Se calcula con la distancia de Levenshtein por palabras. Antes de comparar se normaliza:
 * minúsculas, sin tildes ni diéresis (á → a, ü → u; la ñ se conserva porque cambia la palabra),
 * sin signos de puntuación y con los espacios colapsados. Así "¿Está bien?" y "esta bien" no
 * cuentan como error: el objetivo es medir el reconocimiento, no la ortografía.
 */

/** Normaliza un texto y lo separa en palabras. */
export function normalizeWords(text: string): string[] {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ñ/g, '\uE000')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\uE000/g, 'ñ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

/** Distancia de edición (Levenshtein) entre dos secuencias de palabras. */
export function wordEditDistance(
  reference: readonly string[],
  hypothesis: readonly string[],
): number {
  const m = hypothesis.length;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= reference.length; i++) {
    const curr = [i];
    for (let j = 1; j <= m; j++) {
      const cost = reference[i - 1] === hypothesis[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = curr;
  }
  return prev[m]!;
}

/**
 * WER entre la frase de referencia y la hipótesis del ASR. Devuelve una fracción (0 = perfecto;
 * puede pasar de 1 si el ASR inserta muchas palabras). Si la referencia queda vacía tras normalizar,
 * devuelve 0 cuando la hipótesis también está vacía y 1 en caso contrario.
 */
export function wordErrorRate(referencia: string, hipotesis: string): number {
  const ref = normalizeWords(referencia);
  const hyp = normalizeWords(hipotesis);
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1;
  return wordEditDistance(ref, hyp) / ref.length;
}
