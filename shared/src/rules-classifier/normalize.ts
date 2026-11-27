/**
 * Normalización de texto para el clasificador por reglas (BE4).
 * Es código puro: sin red, sin APIs de Node ni del navegador, para que corra igual en el backend
 * y offline en el celular (FE6).
 */

/**
 * Pasa a minúsculas, quita tildes y diéresis (la "ñ" queda como "n"), cambia la puntuación por
 * espacios y colapsa los espacios. Ejemplo: "¡Se derrumbó el Planchón!" → "se derrumbo el planchon".
 */
export function normalizeText(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Limpia el texto para la descripción: colapsa espacios y saltos de línea, y recorta a `max`. */
export function cleanDescription(texto: string, max = 500): string {
  return texto.replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

/** Escapa un texto para usarlo literalmente dentro de una expresión regular. */
function escapeRegExp(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Convierte un término del diccionario en una expresión regular sobre texto normalizado.
 * - El término se normaliza (tildes y mayúsculas no importan).
 * - Siempre empieza en límite de palabra.
 * - Si termina en `*`, es una raíz: "derram*" coincide con "derrame", "derramado", "derramó".
 * - Si no, debe coincidir con la palabra completa.
 */
export function termToRegExp(termino: string): RegExp {
  const esRaiz = termino.trimEnd().endsWith('*');
  const base = normalizeText(termino.replace(/\*+\s*$/, ''));
  const cuerpo = base.split(' ').map(escapeRegExp).join(' ');
  return new RegExp(`(?:^| )${cuerpo}${esRaiz ? '[a-z0-9]*' : ''}(?= |$)`);
}

/** Palabras que, si aparecen justo antes de un término, lo niegan ("no hay heridos"). */
const NEGATORS = new Set(['no', 'sin', 'nadie', 'ningun', 'ninguno', 'ninguna', 'tampoco', 'ni']);

/**
 * Busca un patrón en el texto normalizado y devuelve `true` si hay al menos una coincidencia
 * que no esté negada por una de las 2 palabras previas. Con `negable = false` no se mira la negación
 * (por ejemplo, en "sin casco", donde el "sin" es parte del término).
 */
export function matchesUnnegated(texto: string, patron: RegExp, negable: boolean): boolean {
  const global = new RegExp(patron.source, 'g');
  for (const m of texto.matchAll(global)) {
    if (!negable) return true;
    const previas = texto.slice(0, m.index).trim().split(' ').slice(-2);
    if (!previas.some((p) => NEGATORS.has(p))) return true;
  }
  return false;
}
