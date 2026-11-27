import type { Emotion, RiskType, Severity } from '../domain/enums.js';
import { termToRegExp } from './normalize.js';

/**
 * Diccionario del clasificador por reglas (BE4): palabras clave y sinónimos en español peruano de
 * mina y obra (informe §2.2), con variantes coloquiales ("pelao") y errores típicos de transcripción
 * ("derame", "insendio", "sona"). Todo se compara sobre texto normalizado (sin tildes, en minúsculas).
 *
 * Convención de términos: una cadena es una palabra o frase completa; si termina en `*` es una raíz.
 * Las expresiones regulares se escriben directamente contra el texto normalizado.
 */

/** Una regla compilada: patrón, peso y si una negación previa ("no hay…") la anula. */
export interface CompiledRule {
  readonly pattern: RegExp;
  readonly weight: number;
  readonly negable: boolean;
}

type RuleSource = string | RegExp | { term: string | RegExp; weight?: number; negable?: boolean };

/** Compila una lista de términos con un peso por defecto. */
function compile(
  fuentes: readonly RuleSource[],
  pesoPorDefecto = 1,
  negable = true,
): CompiledRule[] {
  return fuentes.map((f) => {
    const objeto = typeof f === 'string' || f instanceof RegExp ? { term: f } : f;
    const pattern = typeof objeto.term === 'string' ? termToRegExp(objeto.term) : objeto.term;
    return {
      pattern,
      weight: objeto.weight ?? pesoPorDefecto,
      negable: objeto.negable ?? negable,
    };
  });
}

/** Verbos de caída usados en "cayó una roca", "caen piedras", "se cayó una herramienta". */
const CAIDA = '(?:cae|caen|cayo|cayeron|cayendo|caida de|caida|se cae|se cayo)';
const ARTICULO = '(?: (?:un|una|unos|unas|el|la|los|las|de))?';

/** Patrón de caída de roca: evento de derrumbe. */
export const ROCK_FALL = new RegExp(
  `(?:^| )${CAIDA}${ARTICULO} (?:roca|rocas|piedra|piedras|planchon|planchones|bloque|bloques)(?= |$)`,
);

/** "Se cortó" como lesión, excluyendo cortes de servicios ("se cortó la luz"). */
const CUT_INJURY =
  /(?:^| )se corto(?! (?:la luz|la energia|la corriente|el agua|la senal|el servicio))(?= |$)/;

/** Elementos de protección personal (EPP) para detectar "sin casco", "no tiene arnés", etc. */
const EPP_ITEMS =
  '(?:casco|cascos|arnes|arneses|guante|guantes|lente|lentes|gafas|tapones|tapon|orejeras|' +
  'protector[a-z]*|respirador|respiradores|mascarilla|mascarillas|botas|zapatos de seguridad|' +
  'chaleco|chalecos|barbiquejo|epp|linea de vida|careta|mandil)';
const EPP_MISSING = new RegExp(
  `(?:^| )(?:sin|no (?:tiene|tienen|lleva|llevan|usa|usan|trae|traen|tenia|llevaba)|faltan?|falta de)` +
    `(?: (?:puesto|puesta|puestos|puestas))?(?: (?:el|la|los|las|su|sus|de))? ${EPP_ITEMS}(?= |$)`,
);

/**
 * Términos por tipo de riesgo. Los pesos altos (3) son señales inequívocas; los bajos (1),
 * palabras que suelen aparecer en ese tipo pero también en otros.
 */
export const TYPE_RULES: Readonly<Record<Exclude<RiskType, 'otro'>, readonly CompiledRule[]>> = {
  derrame: [
    ...compile(['derram*', 'derame*', 'fuga de aceite', 'charco de aceite', 'aceite regado'], 3),
    ...compile(
      ['aceite*', 'petroleo', 'hidrocarburo*', 'lubricante*', 'chorre*', 'gotea*', 'goteo'],
      2,
    ),
    ...compile(['combustible', 'diesel', 'fuga', 'relave', 'regado', 'liqueo']),
  ],
  incendio: [
    ...compile(
      ['incendi*', 'insendi*', 'fuego', 'llamas', 'llamarada*', 'explosion', 'exploto'],
      3,
    ),
    ...compile(['humo', 'humareda', 'ardiendo', 'se esta quemando', 'se quema'], 2),
    ...compile(['quema*', 'arde', 'extintor*']),
  ],
  electrico: [
    ...compile(
      ['cable pelado', 'cables pelados', 'cable pelao', 'cables pelaos', 'cortocircuito'],
      3,
    ),
    ...compile(
      ['corto circuito', 'chispa*', 'chisporrote*', 'tablero*', 'electric*', 'energizad*'],
      2,
    ),
    ...compile(['alta tension', 'descarga electrica', 'transformador*'], 2),
    ...compile(['cable*', 'enchufe*', 'tomacorriente*', 'corriente', 'corto', 'voltaje']),
  ],
  derrumbe: [
    ...compile(
      ['derrumb*', 'derumb*', 'planchon*', 'desprendimiento*', 'colaps*', 'se vino abajo'],
      3,
    ),
    ...compile([{ term: ROCK_FALL, weight: 3 }]),
    ...compile(['roca suelta', 'rocas sueltas', 'hundimiento', 'deslizamiento', 'desprendio*'], 2),
    ...compile([
      'talud',
      'shotcrete',
      'sostenimiento',
      'techo',
      'caja techo',
      'fisura*',
      'grieta*',
    ]),
  ],
  gas: [
    ...compile(['olor a gas', 'huele a gas', 'fuga de gas', 'monoxido', 'gases'], 3),
    ...compile(
      ['gas', 'co2', 'asfixia*', 'no se puede respirar', 'falta de aire', 'falta aire'],
      2,
    ),
    ...compile(['maread*', 'ventilacion', 'tufo']),
  ],
  epp_faltante: [
    ...compile([{ term: EPP_MISSING, weight: 3, negable: false }]),
    ...compile(['epp']),
  ],
  persona_herida: [
    ...compile(['herid*', 'atrapad*', 'sangr*', 'inconscient*', 'desmay*', 'electrocutad*'], 3),
    ...compile(
      ['aplastad*', 'no respira', 'no se mueve', 'accidentad*', 'lesionad*', 'fractur*'],
      3,
    ),
    ...compile(['quemadura*', 'golpead*', 'lastimad*', 'se golpeo', 'se fracturo'], 2),
    // "Se cortó la mano" sí; "se cortó la luz" no.
    ...compile([{ term: CUT_INJURY, weight: 2 }]),
    ...compile(['accidente', 'no responde']),
  ],
  caida_objetos: [
    ...compile(
      [
        {
          term: new RegExp(
            `(?:^| )${CAIDA}${ARTICULO} (?:herramienta|herramientas|tubo|tubos|llave|fierro|fierros|` +
              `perno|pernos|balde|material|materiales|objeto|objetos|tabla|tablas|ladrillo|ladrillos|` +
              `carga|plancha|martillo|madera)(?= |$)`,
          ),
          weight: 3,
        },
      ],
      3,
    ),
    ...compile(['caida de objetos', 'carga suspendida', 'objeto suelto', 'objetos sueltos'], 3),
    ...compile(['desde arriba', 'desde el andamio', 'de altura']),
  ],
  acto_inseguro: [
    ...compile(['exceso de velocidad', 'fumando', 'sin permiso', 'sin bloqueo', 'sin bloquear'], 3),
    ...compile(
      ['a toda velocidad', 'manejando rapido', 'ebrio', 'borracho', 'jugando', 'dormido'],
      3,
    ),
    ...compile(
      ['bypass*', 'puentea*', 'no respeta*', 'se salto', 'debajo de la carga', 'con celular'],
      2,
    ),
    ...compile(['velocidad', 'imprudente', 'temerari*']),
  ],
  condicion_insegura: [
    ...compile(
      ['sin baranda', 'falta baranda', 'piso resbaloso', 'resbal*', 'sin senalizacion'],
      3,
    ),
    ...compile(['baranda*', 'hueco*', 'agujero*', 'zanja*', 'buzon', 'escalera*', 'andamio*'], 2),
    ...compile(['sin guarda', 'obstruid*', 'obstaculo*', 'desorden*', 'sin luz', 'iluminacion'], 2),
    ...compile([
      'chute',
      'floja',
      'flojo',
      'piso mojado',
      'barro',
      'berma',
      'parapeto',
      'excavacion',
    ]),
    ...compile(['senalizacion', 'mal estado', 'roto', 'rota', 'oscuro']),
  ],
};

/**
 * Prioridad para desempatar tipos con el mismo puntaje: primero lo que amenaza la vida.
 * También fija el orden en que se recorren los tipos.
 */
export const TYPE_PRIORITY: readonly Exclude<RiskType, 'otro'>[] = [
  'persona_herida',
  'incendio',
  'derrumbe',
  'gas',
  'electrico',
  'caida_objetos',
  'derrame',
  'epp_faltante',
  'acto_inseguro',
  'condicion_insegura',
];

/**
 * Severidad por defecto de cada tipo cuando ningún disparador la fija (CU-02):
 * rojo = riesgo inminente para la vida; ámbar = puede causar lesión en el turno; verde = menor.
 * Ante la duda se elige ámbar: un respaldo no debe subestimar el riesgo.
 */
export const DEFAULT_SEVERITY: Readonly<Record<RiskType, Severity>> = {
  derrame: 'ambar',
  caida_objetos: 'ambar',
  derrumbe: 'ambar',
  incendio: 'rojo',
  electrico: 'ambar',
  gas: 'rojo',
  acto_inseguro: 'ambar',
  condicion_insegura: 'ambar',
  epp_faltante: 'ambar',
  persona_herida: 'rojo',
  otro: 'ambar',
};

/**
 * Disparadores de rojo con emergencia: hay una persona en peligro o un evento en curso.
 * Nunca se rebajan con modificadores como "leve".
 */
export const EMERGENCY_TRIGGERS: readonly CompiledRule[] = [
  ...compile(['emergencia', 'auxilio', 'socorro', 'mayday']),
  ...compile(['herid*', 'atrapad*', 'sangr*', 'inconscient*', 'desmay*', 'electrocutad*']),
  ...compile(['aplastad*', 'no respira', 'no se mueve']),
  ...compile(['incendi*', 'insendi*', 'fuego', 'llamas', 'llamarada*', 'explosion', 'exploto']),
  ...compile(['se esta quemando', 'ardiendo']),
  ...compile(['derrumb*', 'derumb*', 'colaps*', 'se vino abajo', { term: ROCK_FALL }]),
];

/** Disparadores de rojo sin emergencia automática: riesgo inminente, todavía sin víctimas. */
export const RED_TRIGGERS: readonly CompiledRule[] = compile([
  'olor a gas',
  'huele a gas',
  'fuga de gas',
  'monoxido',
  'gases',
  'asfixia*',
  'planchon*',
  'roca suelta',
  'rocas sueltas',
  'humo',
  'humareda',
  'alta tension',
  'peligro inminente',
  'a punto de caer',
  'a punto de caerse',
]);

/** Modificadores que rebajan un nivel la severidad por defecto del tipo (nunca un disparador). */
export const MINOR_MODIFIERS: readonly CompiledRule[] = compile(
  ['leve', 'pequeno', 'pequena', 'poquito', 'poquita', 'chiquito', 'chiquita', 'menor', 'ligero'],
  1,
  false,
).concat(compile(['observacion', 'sugerencia', 'nomas', 'sin importancia'], 1, false));

/** Señales básicas de emoción (RF-17). El orden importa: gana la primera que coincide. */
export const EMOTION_RULES: readonly { emotion: Emotion; rules: readonly CompiledRule[] }[] = [
  {
    emotion: 'miedo',
    rules: compile(['miedo', 'asustad*', 'tengo miedo', 'me da miedo'], 1, false),
  },
  {
    emotion: 'estres',
    rules: compile(['ayuda', 'auxilio', 'socorro', 'desesperad*', 'ayudenme'], 1, false),
  },
  {
    emotion: 'apuro',
    rules: compile(
      ['rapido', 'urgente', 'apurate', 'apurense', 'ya ya', 'pronto', 'vengan ya'],
      1,
      false,
    ),
  },
];
