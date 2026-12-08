/**
 * Capa de control híbrida: *intent router* determinista (guía de voz §2 y §8, arquitectura §5.1).
 *
 * Los comandos cortos y críticos se resuelven aquí, en el cliente y sin red. Todo lo demás se
 * devuelve como `texto_libre` para el triage con LLM. Una emergencia nunca depende del LLM.
 *
 * Criterios:
 * - Emergencia solo con la palabra completa "emergencia" o "auxilio" ("emergente" no cuenta).
 * - Los demás comandos deben ocupar toda la frase (tras quitar muletillas y cortesías), para que
 *   una descripción libre que contiene "dale" o "cancela" no se confunda con un comando.
 * - Un "sí" aislado con confianza baja del ASR pide repetir (guía de voz §8).
 */

export type CorrectableField =
  'zona' | 'tipo' | 'severidad' | 'ubicacion' | 'personasAfectadas' | 'descripcion';

export type ParsedCommand =
  | { intencion: 'emergencia' }
  | { intencion: 'confirmar' }
  /** "sí" aislado con confianza baja: el asistente debe pedir que lo repita. */
  | { intencion: 'repetir'; motivo: 'confianza_baja' }
  /** "no" ante una confirmación explícita: no envía ni descarta (lo decide el diálogo). */
  | { intencion: 'negar' }
  | { intencion: 'cancelar' }
  | { intencion: 'corregir'; campo: CorrectableField | null; valor: string | null }
  | { intencion: 'ayuda' }
  | { intencion: 'mas_detalles' }
  | { intencion: 'estado_reporte' }
  | { intencion: 'habla_mas_lento' }
  | { intencion: 'habla_mas_rapido' }
  | { intencion: 'texto_libre'; texto: string };

export type Intent = ParsedCommand['intencion'];

export interface ParseOptions {
  /** Confianza del ASR (0–1) o `null` si el motor no la entrega. */
  confianza?: number | null;
}

/** Por debajo de esta confianza del ASR, un "sí" aislado no confirma (guía de voz §8). */
export const MIN_CONFIDENCE_ISOLATED_YES = 0.7;

// ── Normalización ──────────────────────────────────────────────────────────

/** Muletillas que se quitan en cualquier posición (solo sonidos de relleno). */
const FILLER_SOUNDS = /^(e+h*|m+|e+m+|a+h+|u+m+|ajá|aja)$/;
/** Muletillas y vocativos que se quitan solo al inicio de la frase. */
const LEADING_FILLERS = new Set([
  'este',
  'bueno',
  'pues',
  'oye',
  'osea',
  'ya',
  'a',
  'ver',
  'safe',
  'hola',
  'mira',
  'okey',
  'ok',
  'ahora',
]);
/** Cortesías que no cambian la intención. */
const POLITENESS = [/\bpor favor\b/g, /\bporfa(vor)?\b/g, /\bgracias\b/g];

/**
 * Normaliza una transcripción: minúsculas, sin tildes ni signos, sin muletillas ni cortesías y con
 * espacios simples. "¡Eh… Sí, envíalo, por favor!" → "si envialo".
 */
export function normalizeTranscript(raw: string): string {
  let text = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:…"'«»()[\]{}-]/g, ' ');
  for (const pattern of POLITENESS) text = text.replace(pattern, ' ');
  text = text.replace(/\bo sea\b/g, ' ');
  const tokens = text.split(/\s+/).filter((t) => t.length > 0 && !FILLER_SOUNDS.test(t));
  // "ok" y "dale" juntos son una confirmación: no se quita el "ok" si es la única palabra.
  while (tokens.length > 1 && LEADING_FILLERS.has(tokens[0]!)) tokens.shift();
  return tokens.join(' ');
}

const NUMBER_WORDS: Record<string, string> = {
  cero: '0',
  uno: '1',
  una: '1',
  un: '1',
  dos: '2',
  tres: '3',
  cuatro: '4',
  cinco: '5',
  seis: '6',
  siete: '7',
  ocho: '8',
  nueve: '9',
  diez: '10',
  once: '11',
  doce: '12',
  trece: '13',
  catorce: '14',
  quince: '15',
  dieciseis: '16',
  diecisiete: '17',
  dieciocho: '18',
  diecinueve: '19',
  veinte: '20',
};

/** Convierte "cuatro" → "4" y "nivel 3" → "nivel 3" (deja el resto igual). */
function numberWordsToDigits(value: string): string {
  return value
    .split(' ')
    .map((t) => NUMBER_WORDS[t] ?? t)
    .join(' ');
}

// ── Reglas ────────────────────────────────────────────────────────────────

const EMERGENCY_WORDS = new Set(['emergencia', 'auxilio']);
const NEGATIONS = new Set(['no', 'sin', 'ninguna', 'ningun', 'tampoco', 'nada']);

const CONFIRM_PATTERNS: RegExp[] = [
  /^(si|sip|claro)( (si|claro|dale|correcto|confirmo|exacto|eso))?$/,
  /^(si )?(envia|enviar|envialo|enviala|envialos|mandalo|mandala|manda|enviado)( (ya|nomas|no mas|el reporte|la alerta|el aviso))?$/,
  /^(si )?(confirmo|confirmar|confirmado|confirma)$/,
  /^(si |ok |okey )?dale( (nomas|no mas|envia|envialo|si))?$/,
  /^(si )?(correcto|exacto|asi es|eso es|esta bien|todo bien|de acuerdo|conforme)( (envialo|envia|dale))?$/,
];

const NEGATE_PATTERNS: RegExp[] = [
  /^no( no)?$/,
  /^(no )?no (lo |la )?(envies|mandes|envie)( todavia| aun)?$/,
];

const CANCEL_PATTERNS: RegExp[] = [
  /^(cancelar|cancela|cancelalo|cancelala|cancelo|cancelado)( (el|este|ese|mi) (reporte|aviso))?( (no mas|nomas|mejor))?$/,
  /^(mejor )?(cancelar|cancela|cancelalo|descartar|descarta|descartalo|anular|anula|anulalo|olvidalo)$/,
  /^(descartar|descarta|anular|anula|borra|borrar) (el|este|ese|mi) (reporte|aviso)$/,
];

const CORRECT_VERB = /^(corregir|corrige|corrijo|corregi|correccion|cambiar|cambia)\b ?(.*)$/;

const HELP_PATTERNS: RegExp[] = [
  /^(ayuda|ayudame)$/,
  /^que (puedo|debo) (hacer|decir)$/,
  /^que mas puedo (hacer|decir)$/,
  /^(como funciona( esto)?|que digo|que hago|que comandos hay|comandos)$/,
];

const MORE_DETAILS_PATTERNS: RegExp[] = [
  /^(dame |quiero |necesito )?mas (detalles|informacion|info)$/,
  /^(detalles|sigue|continua|que mas|lee el resto|lee todo|el resto)$/,
];

const REPORT_STATUS_PATTERNS: RegExp[] = [
  /^que (paso|ha pasado|pasa) con (mi|mis|el) (reporte|reportes|aviso)( de hoy| anterior)?$/,
  /^como (va|van|esta|estan) (mi|mis|el) (reporte|reportes|aviso)$/,
  /^(estado|el estado) (de|del) (mi |mis )?(reporte|reportes|aviso)$/,
  /^(ya )?(llego|recibieron|vieron|atendieron|leyeron) (mi|mis|el) (reporte|reportes|aviso)$/,
];

const SLOWER_PATTERNS: RegExp[] = [
  /^(habla |hablame |habla un poco |un poco )?(mas )?(lento|despacio|pausado)$/,
  /^(no tan rapido|muy rapido|mas lentito|despacito)$/,
];

const FASTER_PATTERNS: RegExp[] = [
  /^(habla |hablame |habla un poco |un poco )?mas (rapido|ligero|rapidito)$/,
  /^(no tan lento|muy lento|apurate|rapido)$/,
];

const FIELD_ALIASES: Array<[CorrectableField, RegExp]> = [
  ['zona', /^(la )?(zona|area|frente|nivel|labor)$/],
  ['tipo', /^(el )?(tipo|riesgo|tipo de riesgo|problema)$/],
  ['severidad', /^(la )?(severidad|gravedad|nivel de riesgo|prioridad|color)$/],
  ['ubicacion', /^(la )?(ubicacion|lugar|sitio|referencia)$/],
  ['personasAfectadas', /^(las )?(personas|personas afectadas|afectados|heridos|trabajadores)$/],
  ['descripcion', /^(la )?(descripcion|detalle)$/],
];

/** Palabras que, solas, ya expresan que sí se envíe. */
const CONFIRM_WORD =
  /^(si|sip|claro|dale|correcto|exacto|conforme|adelante|envia|enviar|envialo|enviala|envialos|envienlo|envie|manda|mandar|mandalo|mandala|confirmo|confirmar|confirmado|confirma|confirmalo|confirmala)$/;
/** Palabras que pueden acompañar a una confirmación sin cambiarla. */
const CONFIRM_COMPANION = new Set(
  'lo la el reporte alerta aviso ya nomas ok okey listo bien esta todo asi es eso de acuerdo que pues puedes quiero enviado mas'.split(
    ' ',
  ),
);

/**
 * Confirmación dicha con naturalidad ("envíalo sí", "lo confirmo, sí"): toda la frase son palabras
 * de confirmar o de acompañamiento, así una descripción de un riesgo no se confunde con un "sí".
 */
function isConfirmation(text: string): boolean {
  const tokens = text.split(' ');
  return (
    tokens.length <= 8 &&
    tokens.some((t) => CONFIRM_WORD.test(t)) &&
    tokens.every((t) => CONFIRM_WORD.test(t) || CONFIRM_COMPANION.has(t))
  );
}

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

function resolveField(phrase: string): CorrectableField | null {
  const clean = phrase.trim();
  for (const [field, pattern] of FIELD_ALIASES) {
    if (pattern.test(clean)) return field;
  }
  return null;
}

/**
 * Interpreta la parte que sigue a "corregir": "la zona es 4", "zona a cuatro", "son 3 personas",
 * "el tipo por derrame". Devuelve `campo` y `valor` en `null` si no los encuentra
 * (el diálogo preguntará "¿Qué quieres corregir?").
 */
function parseCorrection(rest: string): { campo: CorrectableField | null; valor: string | null } {
  const tail = rest.replace(/^(el|la|los|las|que|de|del)\s+(?=(el|la|los|las)\b)/, '').trim();
  if (!tail) return { campo: null, valor: null };

  // "son 3 personas" / "son tres heridos" / "hay 2 afectados"
  const people = tail.match(
    /^(son|eran|hay|fueron)?\s*(\S+) (personas|afectados|heridos|trabajadores)$/,
  );
  if (people) return { campo: 'personasAfectadas', valor: numberWordsToDigits(people[2]!) };

  // "<campo> es|era|a|por|en|seria <valor>"  ·  "<campo> <valor>"
  const withConnector = tail.match(/^(.+?)\s+(?:es|era|seria|son|a|por|en|debe ser|=)\s+(.+)$/);
  const candidates: Array<[string, string]> = [];
  if (withConnector) candidates.push([withConnector[1]!, withConnector[2]!]);
  const words = tail.split(' ');
  for (let i = Math.min(3, words.length - 1); i >= 1; i--) {
    candidates.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  }
  candidates.push([tail, '']);

  for (const [fieldPhrase, rawValue] of candidates) {
    const campo = resolveField(fieldPhrase);
    if (!campo) continue;
    let valor = rawValue.replace(/^(la|el|los|las|un|una)\s+(?=\S)/, '').trim();
    if (campo === 'zona' || campo === 'personasAfectadas') {
      valor = numberWordsToDigits(valor).replace(/^(zona|nivel|numero)\s+/, '');
    }
    return { campo, valor: valor.length > 0 ? valor : null };
  }
  return { campo: null, valor: tail };
}

function hasEmergencyWord(tokens: string[]): boolean {
  return tokens.some((token, i) => {
    if (!EMERGENCY_WORDS.has(token)) return false;
    // "no es emergencia", "sin emergencia": se descarta para no disparar una alerta falsa.
    const before = tokens.slice(Math.max(0, i - 2), i);
    return !before.some((t) => NEGATIONS.has(t));
  });
}

/**
 * Devuelve la intención de una transcripción. Es una función pura, síncrona y sin red.
 *
 * @example parseCommand('corregir, la zona es 4') // { intencion: 'corregir', campo: 'zona', valor: '4' }
 */
export function parseCommand(raw: string, options: ParseOptions = {}): ParsedCommand {
  const text = normalizeTranscript(raw);
  const tokens = text.length > 0 ? text.split(' ') : [];
  if (tokens.length === 0) return { intencion: 'texto_libre', texto: raw.trim() };

  if (hasEmergencyWord(tokens)) return { intencion: 'emergencia' };

  if (matchesAny(text, CONFIRM_PATTERNS) || isConfirmation(text)) {
    const confianza = options.confianza;
    const isolatedYes = text === 'si' || text === 'sip';
    if (isolatedYes && confianza != null && confianza < MIN_CONFIDENCE_ISOLATED_YES) {
      return { intencion: 'repetir', motivo: 'confianza_baja' };
    }
    return { intencion: 'confirmar' };
  }
  if (matchesAny(text, NEGATE_PATTERNS)) return { intencion: 'negar' };
  if (matchesAny(text, CANCEL_PATTERNS)) return { intencion: 'cancelar' };

  const correction = text.match(CORRECT_VERB);
  if (correction) return { intencion: 'corregir', ...parseCorrection(correction[2] ?? '') };

  if (matchesAny(text, HELP_PATTERNS)) return { intencion: 'ayuda' };
  if (matchesAny(text, MORE_DETAILS_PATTERNS)) return { intencion: 'mas_detalles' };
  if (matchesAny(text, REPORT_STATUS_PATTERNS)) return { intencion: 'estado_reporte' };
  if (matchesAny(text, SLOWER_PATTERNS)) return { intencion: 'habla_mas_lento' };
  if (matchesAny(text, FASTER_PATTERNS)) return { intencion: 'habla_mas_rapido' };

  return { intencion: 'texto_libre', texto: raw.trim() };
}

/** Objeto de conveniencia para inyectar el parser como dependencia. */
export const CommandParser = {
  parse: parseCommand,
  normalize: normalizeTranscript,
} as const;
