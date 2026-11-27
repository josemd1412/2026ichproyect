/**
 * Extracción de campos con reglas (BE4): zona, ubicación y personas afectadas.
 * Todas las funciones reciben texto ya normalizado con `normalizeText`.
 */

/** Números del 0 al 20 dichos con palabras, tal como los transcribe el ASR. */
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  cero: 0,
  uno: 1,
  una: 1,
  un: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
};

/** Palabras numéricas válidas después de "zona" ("un" y "una" no: serían ambiguas). */
const ZONE_WORDS = Object.keys(NUMBER_WORDS).filter((w) => w !== 'un' && w !== 'una');
const ZONE_VALUE = `(\\d{1,3}|${ZONE_WORDS.join('|')}|[a-h])`;

/**
 * Patrones de zona, del más explícito al menos explícito:
 * "zona 3", "zona tres", "sona 3" (error de ASR), "área 3", "sector 3", y "en la 3".
 * En "en la 3" solo se aceptan dígitos o palabras numéricas, nunca letras.
 */
const ZONE_PATTERNS: readonly RegExp[] = [
  new RegExp(`(?:^| )(?:zona|sona|zone|area|sector) (?:numero |nro |n )?${ZONE_VALUE}(?= |$)`),
  new RegExp(`(?:^| )en la (\\d{1,3}|${ZONE_WORDS.join('|')})(?= |$)`),
];

/** Convierte una palabra numérica o un dígito a texto de dígitos; las letras se devuelven en mayúscula. */
function toZoneId(valor: string): string {
  if (/^\d+$/.test(valor)) return String(Number(valor));
  const n = NUMBER_WORDS[valor];
  if (n !== undefined) return String(n);
  return valor.toUpperCase();
}

/** Extrae la zona ("zona tres" → "3"). Devuelve `null` si no aparece. */
export function extractZone(texto: string): string | null {
  for (const patron of ZONE_PATTERNS) {
    const m = patron.exec(texto);
    if (m?.[1]) return toZoneId(m[1]);
  }
  return null;
}

const STOP_WORDS = new Set(['zona', 'sona', 'y', 'pero', 'porque', 'en', 'que', 'por']);

/**
 * Extrae una referencia de ubicación sencilla: "cerca de la chancadora", "al lado del taller".
 * Devuelve hasta 3 palabras después del conector, o `null`.
 */
export function extractLocation(texto: string): string | null {
  const m =
    /(?:^| )((?:cerca|al lado|junto|frente|debajo|encima|dentro|detras)(?: (?:de|a))?(?: (?:la|el|los|las|del|al))?) ([a-z0-9]+(?: [a-z0-9]+){0,2})/.exec(
      texto,
    );
  if (!m?.[1] || !m[2]) return null;
  // Corta en la primera palabra que inicia otra idea (zona, conectores comunes).
  const palabras = m[2].split(' ');
  const corte = palabras.findIndex((p) => STOP_WORDS.has(p));
  const util = corte === -1 ? palabras : palabras.slice(0, corte);
  return util.length === 0 ? null : `${m[1]} ${util.join(' ')}`;
}

const PERSON_NOUNS =
  '(?:persona|personas|trabajador|trabajadores|companero|companeros|operario|operarios|herido|' +
  'heridos|atrapado|atrapados|maestro|maestros|obrero|obreros|colaborador|colaboradores)';

/**
 * Cuenta personas afectadas cuando el texto lo dice: "dos heridos", "un compañero atrapado".
 * Solo se usa para `persona_herida`; en otro caso es `null` (desconocido).
 */
export function extractAffectedPeople(texto: string): number | null {
  const m = new RegExp(
    `(?:^| )(\\d{1,2}|${Object.keys(NUMBER_WORDS).join('|')}) ${PERSON_NOUNS}(?= |$)`,
  ).exec(texto);
  if (m?.[1]) {
    const valor = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
    if (valor !== undefined) return valor;
  }
  // Sin número explícito, una víctima mencionada cuenta como 1.
  return new RegExp(`(?:^| )${PERSON_NOUNS}(?= |$)`).test(texto) ||
    /(?:^| )alguien(?= |$)/.test(texto)
    ? 1
    : null;
}
