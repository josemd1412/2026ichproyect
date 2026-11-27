/**
 * Normalización de la salida del LLM antes y después de validar con Zod (BE6).
 *
 * Antes de validar solo se corrigen errores evidentes de formato (por ejemplo, `confianza: 85`
 * → 0.85 o `"Ámbar"` → `ambar`); nada que cambie el sentido del reporte. Después de validar se
 * aplican las reglas de coherencia que no dependen del modelo: la zona debe existir en el área
 * (no se inventan zonas) y `faltantes` debe reflejar si hay zona.
 */
import { EMOTIONS, MISSING_FIELDS, type MissingField, type TriageResult } from '@safemine/shared';

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  uno: 1,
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

const ZONE_PREFIX = /^(?:la\s+)?(?:zona|sona|zone|area|sector|nivel)\s+(?:(?:numero|nro|n)\s+)?/;

/** Minúsculas y sin tildes: "Ámbar" → "ambar". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** `"Caída de objetos"` → `caida_de_objetos`; `"caida objetos"` → `caida_objetos`. */
function enumLike(text: string): string {
  return plain(text)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Identificador canónico de una zona: "Zona 3", "zona tres", "3" y 3 → "3"; "zona b" → "B".
 * Devuelve `null` si no hay nada reconocible.
 */
export function normalizeZone(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value !== 'string') return null;
  const rest = plain(value).replace(ZONE_PREFIX, '').trim();
  if (rest === '' || rest === 'null' || rest === 'ninguna' || rest === 'desconocida') return null;
  if (/^\d+$/.test(rest)) return String(Number(rest));
  const n = NUMBER_WORDS[rest];
  if (n !== undefined) return String(n);
  return rest.toUpperCase();
}

function toNumber(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return value;
}

function emptyToNull(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? null : value;
}

/**
 * Corrige errores evidentes de formato del modelo antes de validar. Devuelve un objeto nuevo;
 * lo que no se puede corregir sin adivinar se deja tal cual para que Zod lo rechace.
 */
export function normalizeLlmOutput(raw: unknown, texto: string): unknown {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const out: Record<string, unknown> = { ...(raw as Record<string, unknown>) };

  if (typeof out.tipo === 'string') out.tipo = enumLike(out.tipo);
  if (typeof out.severidad === 'string') out.severidad = enumLike(out.severidad);

  // Confianza en porcentaje (1 < c ≤ 100) → fracción. 0–1 se deja; > 100 lo rechaza Zod.
  const confianza = toNumber(out.confianza);
  out.confianza =
    typeof confianza === 'number' && confianza > 1 && confianza <= 100
      ? confianza / 100
      : confianza;

  if (typeof out.zona === 'number') out.zona = String(out.zona);
  out.zona = emptyToNull(out.zona);
  out.ubicacion = emptyToNull(out.ubicacion);

  const personas = toNumber(emptyToNull(out.personasAfectadas));
  out.personasAfectadas = personas === undefined ? null : personas;

  if (typeof out.esEmergencia === 'string') {
    const v = plain(out.esEmergencia);
    if (v === 'true' || v === 'si') out.esEmergencia = true;
    else if (v === 'false' || v === 'no') out.esEmergencia = false;
  }

  // Emoción: se acepta con tildes; un valor fuera de la lista no es crítico y queda en null.
  if (out.emocionInferida === undefined || out.emocionInferida === '') out.emocionInferida = null;
  if (typeof out.emocionInferida === 'string') {
    const e = enumLike(out.emocionInferida);
    out.emocionInferida = (EMOTIONS as readonly string[]).includes(e) ? e : null;
  }

  // Faltantes: null o ausente → []; se descartan valores fuera de la lista cerrada.
  if (out.faltantes === undefined || out.faltantes === null) out.faltantes = [];
  if (Array.isArray(out.faltantes)) {
    out.faltantes = out.faltantes
      .filter((f): f is string => typeof f === 'string')
      .map(enumLike)
      .filter((f) => (MISSING_FIELDS as readonly string[]).includes(f));
  }

  // Descripción: si falta, se usa la transcripción; nunca más de 500 caracteres.
  if (out.descripcion === undefined || out.descripcion === null || out.descripcion === '') {
    out.descripcion = texto.trim();
  }
  if (typeof out.descripcion === 'string') out.descripcion = out.descripcion.slice(0, 500);

  return out;
}

/**
 * Reglas de coherencia posteriores a la validación (valen para el LLM y para las reglas):
 * - La zona se lleva a su identificador canónico y, si hay lista de zonas válidas, debe estar en
 *   ella; si no, queda `null` (no se inventan zonas).
 * - `faltantes` contiene `zona` si y solo si no hay zona.
 * - Una emergencia siempre es roja.
 */
export function applyConsistency(
  result: TriageResult,
  zonasValidas: readonly string[],
): TriageResult {
  let zona = normalizeZone(result.zona);
  if (zona !== null && zonasValidas.length > 0) {
    const validas = new Set(zonasValidas.map(normalizeZone));
    if (!validas.has(zona)) zona = null;
  }
  const faltantes: MissingField[] = result.faltantes.filter(
    (f, i, all) => f !== 'zona' && all.indexOf(f) === i,
  );
  if (zona === null) faltantes.unshift('zona');
  return {
    ...result,
    zona,
    severidad: result.esEmergencia ? 'rojo' : result.severidad,
    faltantes,
  };
}
