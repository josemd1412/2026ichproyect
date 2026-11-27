import type { Emotion, MissingField, RiskType, Severity } from '../domain/enums.js';
import type { TriageResult } from '../schemas/triage.js';
import {
  DEFAULT_SEVERITY,
  EMERGENCY_TRIGGERS,
  EMOTION_RULES,
  MINOR_MODIFIERS,
  RED_TRIGGERS,
  TYPE_PRIORITY,
  TYPE_RULES,
  type CompiledRule,
} from './dictionary.js';
import { extractAffectedPeople, extractLocation, extractZone } from './extract.js';
import { cleanDescription, matchesUnnegated, normalizeText, termToRegExp } from './normalize.js';

/**
 * Clasificador por reglas (BE4): respaldo determinista del LLM (guía de voz §2).
 * Se usa en el backend cuando el LLM falla o se pasa del tiempo, y offline en el celular (FE6).
 * Es puro: no usa red, ni APIs de Node, ni del navegador.
 */

/** Confianza máxima que puede declarar el clasificador: es un respaldo, no un juicio fino. */
export const RULES_MAX_CONFIDENCE = 0.6;

/** Término extra del área o del usuario (RF-16): por ejemplo, "chute atorado" → condición insegura. */
export interface VocabularyTerm {
  /** Palabra o frase; tildes y mayúsculas no importan. Termina en `*` para usarla como raíz. */
  termino: string;
  tipo: Exclude<RiskType, 'otro'>;
  /** Peso del término (por defecto 3: el vocabulario propio pesa como una señal inequívoca). */
  peso?: number;
}

export interface RulesClassifierOptions {
  /** Vocabulario personalizado del área o del usuario (RF-16). */
  vocabulario?: readonly VocabularyTerm[];
}

/**
 * Resultado del clasificador: es un `TriageResult` válido más dos marcas que lo identifican como
 * clasificación provisional (el esquema Zod de B2 ignora los campos extra al validar).
 */
export interface RulesTriageResult extends TriageResult {
  /** Siempre `true`: el reporte queda como "clasificación provisional" hasta que el LLM o una persona lo revise. */
  provisional: true;
  /** Origen de la clasificación. */
  fuente: 'reglas';
}

/** Indica si un resultado de triage viene del clasificador por reglas (y por tanto es provisional). */
export function isProvisional(resultado: object): resultado is RulesTriageResult {
  return 'provisional' in resultado && resultado.provisional === true;
}

/** Suma los pesos de las reglas que coinciden sin estar negadas, y cuenta cuántas coinciden. */
function score(
  texto: string,
  reglas: readonly CompiledRule[],
): { puntos: number; aciertos: number } {
  let puntos = 0;
  let aciertos = 0;
  for (const r of reglas) {
    if (matchesUnnegated(texto, r.pattern, r.negable)) {
      puntos += r.weight;
      aciertos += 1;
    }
  }
  return { puntos, aciertos };
}

function anyMatch(texto: string, reglas: readonly CompiledRule[]): boolean {
  return reglas.some((r) => matchesUnnegated(texto, r.pattern, r.negable));
}

/** Elige el tipo con más puntos; empata por prioridad (primero lo que amenaza la vida). */
function pickType(
  texto: string,
  vocabulario: readonly VocabularyTerm[],
): { tipo: RiskType; aciertos: number } {
  let mejor: { tipo: RiskType; puntos: number; aciertos: number } = {
    tipo: 'otro',
    puntos: 0,
    aciertos: 0,
  };
  for (const tipo of TYPE_PRIORITY) {
    const extra: CompiledRule[] = vocabulario
      .filter((v) => v.tipo === tipo && normalizeText(v.termino).length > 0)
      .map((v) => ({ pattern: termToRegExp(v.termino), weight: v.peso ?? 3, negable: true }));
    const { puntos, aciertos } = score(texto, [...TYPE_RULES[tipo], ...extra]);
    // Estricto ">": ante empate se queda el de mayor prioridad (recorrido antes).
    if (puntos > mejor.puntos) mejor = { tipo, puntos, aciertos };
  }
  return { tipo: mejor.tipo, aciertos: mejor.aciertos };
}

const DOWNGRADE: Readonly<Record<Severity, Severity>> = {
  rojo: 'ambar',
  ambar: 'verde',
  verde: 'verde',
};

/**
 * Severidad y emergencia por reglas (CU-02):
 * 1. Un disparador de emergencia ("atrapado", "herido", "incendio", "derrumbe", "emergencia"…) → rojo y emergencia.
 * 2. Un disparador de riesgo inminente ("olor a gas", "planchón", "humo"…) → rojo sin emergencia automática.
 * 3. Si no, la severidad por defecto del tipo, rebajada un nivel si hay un modificador ("leve", "observación").
 */
function pickSeverity(
  texto: string,
  tipo: RiskType,
): { severidad: Severity; esEmergencia: boolean } {
  if (anyMatch(texto, EMERGENCY_TRIGGERS)) return { severidad: 'rojo', esEmergencia: true };
  if (anyMatch(texto, RED_TRIGGERS)) return { severidad: 'rojo', esEmergencia: false };
  const base = DEFAULT_SEVERITY[tipo];
  return {
    severidad: anyMatch(texto, MINOR_MODIFIERS) ? DOWNGRADE[base] : base,
    esEmergencia: false,
  };
}

/**
 * Emoción básica (RF-17): "miedo" → miedo; "ayuda", "auxilio", palabras repetidas ("ayuda ayuda")
 * o "por favor" dicho 2 veces o más → estrés; "rápido", "urgente" → apuro. Sin señales → `null`.
 */
function inferEmotion(texto: string): Emotion | null {
  for (const { emotion, rules } of EMOTION_RULES) {
    if (emotion === 'estres') {
      const porFavor = texto.match(/(?:^| )por favor(?= |$)/g)?.length ?? 0;
      const repetida = /(?:^| )([a-z]{3,}) \1(?= |$)/.test(texto);
      if (porFavor >= 2 || repetida) return 'estres';
    }
    if (anyMatch(texto, rules)) return emotion;
  }
  return null;
}

/**
 * Confianza baja y explícita: 0.3 sin tipo, 0.4 con una señal, 0.5 con varias señales del mismo tipo,
 * y +0.1 si además se reconoció la zona. Nunca supera `RULES_MAX_CONFIDENCE` (0.6).
 */
function confidence(tipo: RiskType, aciertos: number, zona: string | null): number {
  if (tipo === 'otro') return 0.3;
  const base = aciertos >= 2 ? 0.5 : 0.4;
  return Math.min(RULES_MAX_CONFIDENCE, base + (zona ? 0.1 : 0));
}

/**
 * Clasifica una transcripción con reglas y devuelve un resultado compatible con `TriageResult`,
 * marcado como provisional.
 */
export function classifyByRules(
  texto: string,
  opciones: RulesClassifierOptions = {},
): RulesTriageResult {
  const normal = normalizeText(texto);
  const descripcion = cleanDescription(texto, 500);
  const { tipo, aciertos } = pickType(normal, opciones.vocabulario ?? []);
  const zona = extractZone(normal);
  const { severidad, esEmergencia } = pickSeverity(normal, tipo);

  const faltantes: MissingField[] = [];
  if (tipo === 'otro') faltantes.push('tipo');
  if (zona === null) faltantes.push('zona');
  if (descripcion.length === 0) faltantes.push('descripcion');

  return {
    tipo,
    zona,
    ubicacion: extractLocation(normal),
    descripcion,
    personasAfectadas: tipo === 'persona_herida' ? extractAffectedPeople(normal) : null,
    severidad,
    esEmergencia,
    confianza: confidence(tipo, aciertos, zona),
    emocionInferida: inferEmotion(normal),
    faltantes,
    provisional: true,
    fuente: 'reglas',
  };
}
