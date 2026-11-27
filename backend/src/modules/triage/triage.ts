/**
 * Triage del reporte (BE6; HU-03, HU-04, HU-05; RF-05, RF-06, RF-07; RNF-18).
 *
 * Flujo (arquitectura §5 y §5.1):
 *   prompt → `completeJson` → normalización → validación Zod → (inválido: 1 reintento)
 *   → si vuelve a fallar o el proveedor falla/se pasa del tiempo: `classifyByRules` (provisional)
 *   → coherencia (zonas válidas, faltantes) → RAG ligero (protocolo del catálogo + cita)
 *   → modo de confirmación → mensaje del asistente con plantillas.
 *
 * No expone rutas HTTP: `POST /reports/draft` lo hace BE7. El proveedor LLM se recibe por
 * inyección (`deps.llm`, normalmente `app.llm`) para poder probar con `MockProvider`.
 */
import {
  classifyByRules,
  confirmationMode,
  IMPLICIT_THRESHOLD,
  TriageResult,
  type ConfirmationMode,
  type RulesTriageResult,
  type Severity,
  type Emotion,
  type Protocol,
  type RiskType,
  type VocabularyTerm,
} from '@safemine/shared';
import {
  DEFAULT_LLM_TIMEOUT_MS,
  LlmProviderError,
  LlmTimeoutError,
  type LlmProvider,
} from '../llm-gateway';
import {
  findProtocol as findProtocolInDb,
  formatCitation,
  formatDetail,
  GENERIC_INSTRUCTION,
  genericProtocol,
  isGenericProtocol,
} from '../protocols';
import { buildMessageParts, joinMessage, type MessageParts } from './message';
import { applyConsistency, normalizeLlmOutput, normalizeZone } from './normalize';
import { buildSystemPrompt, TRIAGE_JSON_SCHEMA } from './prompt';

/** Reintentos del LLM ante una respuesta que no cumple el esquema (HU-03, criterio 3). */
export const MAX_LLM_RETRIES = 1;

/**
 * Tiempo máximo de cada llamada al LLM, leído de `LLM_TIMEOUT_MS` (por defecto 8000 ms).
 * Un valor vacío, no numérico o ≤ 0 usa el valor por defecto.
 */
export function triageTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.LLM_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_LLM_TIMEOUT_MS;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : DEFAULT_LLM_TIMEOUT_MS;
}

export interface TriageContext {
  /** Zona donde está el operario (sesión). Solo se propone en la pregunta; nunca se asume. */
  zonaActual?: string | null;
  /** Zonas válidas del área ("Zona 3" o "3"). Si se indican, una zona fuera de la lista queda en null. */
  zonasValidas?: readonly string[];
  /** Vocabulario del área (RF-16). */
  vocabularioArea?: readonly VocabularyTerm[];
  /** Vocabulario aprendido del usuario (RF-16). */
  vocabularioUsuario?: readonly VocabularyTerm[];
  /** Emoción declarada por el operario (RF-17); tiene prioridad sobre la inferida. */
  emocionDeclarada?: Emotion | null;
}

/** Busca el protocolo del catálogo para un tipo y una transcripción (por defecto, BE5 en la base). */
export type ProtocolFinder = (tipo: RiskType, texto: string) => Promise<Protocol>;

export interface TriageDeps {
  /** Proveedor LLM (en Fastify, `app.llm`). */
  llm: LlmProvider;
  /** Recuperación del protocolo; por defecto `findProtocol` de BE5. */
  findProtocol?: ProtocolFinder;
  /** Tiempo máximo por llamada; por defecto `triageTimeoutMs()`. */
  timeoutMs?: number;
  /** Reloj en milisegundos (tests). */
  now?: () => number;
}

/** Origen de la clasificación. */
export type TriageSource = 'llm' | 'reglas';

/** Etapa donde falló el pipeline (D14): el LLM o la lógica posterior (catálogo de protocolos). */
export type TriageFailureStage = 'llm' | 'logica';

/** Motivo del fallo: tiempo agotado, error del proveedor, esquema inválido o protocolo no disponible. */
export type TriageFailureReason = 'timeout' | 'proveedor' | 'esquema' | 'protocolo';

/** Ajuste de seguridad aplicado al cruzar el resultado del LLM con las reglas. */
export type SafetyAdjustment = 'severidad_minima_roja' | 'sin_implicita_por_desacuerdo';

export interface TriageTelemetry {
  /** Latencia total del triage (LLM + reintento + reglas + protocolo). */
  latenciaMs: number;
  /** Tiempo acumulado en llamadas al LLM. */
  latenciaLlmMs: number;
  fuente: TriageSource;
  /** Reintentos del LLM que se hicieron (0 o 1). */
  reintentos: number;
  etapaFallo: TriageFailureStage | null;
  motivoFallo: TriageFailureReason | null;
  /** Detalle técnico del fallo, para el registro (no se muestra al operario). */
  detalleFallo: string | null;
  /** Ajustes de seguridad aplicados al resultado del LLM tras compararlo con las reglas. */
  ajustes: SafetyAdjustment[];
  proveedor: LlmProvider['name'];
  modelo: string;
}

export interface TriageProtocol {
  /** Id del protocolo en la base, o `null` si es la instrucción genérica (no existe en la base). */
  id: string | null;
  codigo: string;
  titulo: string;
  generico: boolean;
  /** Lo que se lee de inmediato: la cita con ≤ 3 pasos, o la instrucción genérica. */
  cita: string;
  /** Pasos restantes para "más detalles" (HU-05, criterio 3). */
  detalle: string;
}

export interface TriageOutcome {
  /** Resultado validado con el esquema compartido. */
  resultado: TriageResult;
  /** `true` si lo clasificó el respaldo por reglas ("clasificación provisional"). */
  provisional: boolean;
  fuente: TriageSource;
  modoConfirmacion: ConfirmationMode;
  /** Id del protocolo para guardar en el reporte (`null` si es genérico). */
  protocoloId: string | null;
  protocolo: TriageProtocol;
  /** Mensaje completo para TTS y texto en pantalla. */
  mensaje: string;
  /** Partes del mensaje, por si el frontend las muestra por separado. */
  mensajePartes: MessageParts;
  telemetria: TriageTelemetry;
}

interface LlmAttempt {
  result: TriageResult | null;
  reintentos: number;
  latenciaLlmMs: number;
  motivoFallo: Exclude<TriageFailureReason, 'protocolo'> | null;
  detalleFallo: string | null;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Llama al LLM y valida; reintenta 1 vez si la salida no cumple el esquema. */
async function runLlm(
  texto: string,
  system: string,
  deps: Required<Pick<TriageDeps, 'llm' | 'timeoutMs' | 'now'>>,
): Promise<LlmAttempt> {
  let latenciaLlmMs = 0;
  let detalleFallo: string | null = null;
  for (let intento = 0; intento <= MAX_LLM_RETRIES; intento++) {
    const t0 = deps.now();
    let raw: unknown;
    try {
      raw = await deps.llm.completeJson({
        system,
        user: texto,
        jsonSchema: TRIAGE_JSON_SCHEMA,
        timeoutMs: deps.timeoutMs,
      });
    } catch (error) {
      latenciaLlmMs += deps.now() - t0;
      const motivo = error instanceof LlmTimeoutError ? 'timeout' : 'proveedor';
      if (!(error instanceof LlmProviderError)) {
        // Un fallo inesperado del adaptador se trata igual que un error del proveedor.
        detalleFallo = `Fallo inesperado del proveedor LLM: ${describe(error)}`;
      } else {
        detalleFallo = error.message;
      }
      return {
        result: null,
        reintentos: intento,
        latenciaLlmMs,
        motivoFallo: motivo,
        detalleFallo,
      };
    }
    latenciaLlmMs += deps.now() - t0;
    const parsed = TriageResult.safeParse(normalizeLlmOutput(raw, texto));
    if (parsed.success) {
      return {
        result: parsed.data,
        reintentos: intento,
        latenciaLlmMs,
        motivoFallo: null,
        detalleFallo: null,
      };
    }
    detalleFallo = `Salida del LLM fuera del esquema: ${parsed.error.issues
      .map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`)
      .join('; ')}`;
  }
  return {
    result: null,
    reintentos: MAX_LLM_RETRIES,
    latenciaLlmMs,
    motivoFallo: 'esquema',
    detalleFallo,
  };
}

const SEVERITY_RANK: Readonly<Record<Severity, number>> = { verde: 0, ambar: 1, rojo: 2 };

/** Confianza máxima de un verde que las reglas ven más grave: fuerza la confirmación explícita. */
const DISAGREEMENT_CONFIDENCE = Math.round((IMPLICIT_THRESHOLD - 0.01) * 100) / 100;

/**
 * Red de seguridad determinista sobre el resultado del LLM (guía de voz §2, RNF-18). El modelo
 * local pequeño tiende a responder "verde" con confianza 1; las reglas no deciden, pero:
 * - `severidad_minima_roja`: si las reglas detectan un disparador rojo, el LLM no puede rebajarlo.
 * - `sin_implicita_por_desacuerdo`: si el LLM dice verde y las reglas reconocen el riesgo y lo ven
 *   más grave, la confianza
 *   baja de 0.8 para que el operario confirme explícitamente (un verde dudoso no se envía solo).
 */
function crossCheck(
  result: TriageResult,
  reglas: RulesTriageResult,
): { result: TriageResult; ajustes: SafetyAdjustment[] } {
  const ajustes: SafetyAdjustment[] = [];
  let { severidad, confianza } = result;
  if (reglas.severidad === 'rojo' && severidad !== 'rojo') {
    severidad = 'rojo';
    ajustes.push('severidad_minima_roja');
  }
  if (
    severidad === 'verde' &&
    reglas.tipo !== 'otro' &&
    SEVERITY_RANK[reglas.severidad] > SEVERITY_RANK.verde &&
    confianza > DISAGREEMENT_CONFIDENCE
  ) {
    confianza = DISAGREEMENT_CONFIDENCE;
    ajustes.push('sin_implicita_por_desacuerdo');
  }
  return { result: { ...result, severidad, confianza }, ajustes };
}

function toTriageProtocol(protocol: Protocol): TriageProtocol {
  const generico = isGenericProtocol(protocol);
  return {
    id: generico ? null : protocol.id,
    codigo: protocol.codigo,
    titulo: protocol.titulo,
    generico,
    // El genérico no está en el catálogo: se da la instrucción sin citar un código (HU-05, criterio 2).
    cita: generico ? GENERIC_INSTRUCTION : formatCitation(protocol),
    detalle: formatDetail(protocol),
  };
}

/**
 * Clasifica una transcripción y arma la respuesta del asistente.
 *
 * Nunca lanza por fallos del LLM ni del catálogo: en el peor caso devuelve la clasificación por
 * reglas (provisional) con la instrucción genérica.
 */
export async function triage(
  texto: string,
  contexto: TriageContext,
  deps: TriageDeps,
): Promise<TriageOutcome> {
  const now = deps.now ?? (() => performance.now());
  const timeoutMs = deps.timeoutMs ?? triageTimeoutMs();
  const finder = deps.findProtocol ?? ((tipo, t) => findProtocolInDb(tipo, t));
  const start = now();

  const zonasValidas = (contexto.zonasValidas ?? [])
    .map(normalizeZone)
    .filter((z): z is string => z !== null);
  const vocabulario = [...(contexto.vocabularioArea ?? []), ...(contexto.vocabularioUsuario ?? [])];
  const system = buildSystemPrompt({ zonasValidas, vocabulario });

  // 1. LLM con validación y reintento; 2. respaldo por reglas.
  const llm = await runLlm(texto, system, { llm: deps.llm, timeoutMs, now });
  const fuente: TriageSource = llm.result ? 'llm' : 'reglas';
  const reglas = classifyByRules(texto, { vocabulario });
  const cruce = llm.result ? crossCheck(llm.result, reglas) : null;
  const base = cruce?.result ?? TriageResult.parse(reglas);
  const resultado = applyConsistency(base, zonasValidas);

  // 3. RAG ligero: el protocolo sale del catálogo, nunca del modelo.
  let etapaFallo: TriageFailureStage | null = llm.motivoFallo ? 'llm' : null;
  let motivoFallo: TriageFailureReason | null = llm.motivoFallo;
  let detalleFallo = llm.detalleFallo;
  let protocol: Protocol;
  try {
    protocol = await finder(resultado.tipo, texto);
  } catch (error) {
    protocol = genericProtocol(resultado.tipo);
    if (!etapaFallo) {
      etapaFallo = 'logica';
      motivoFallo = 'protocolo';
      detalleFallo = `No se pudo leer el catálogo de protocolos: ${describe(error)}`;
    }
  }
  const protocolo = toTriageProtocol(protocol);

  // 4. Confirmación según el riesgo y mensaje con plantillas.
  const modoConfirmacion = confirmationMode(resultado.severidad, resultado.confianza, {
    esEmergencia: resultado.esEmergencia,
    faltantes: resultado.faltantes,
  });
  const mensajePartes = buildMessageParts({
    resultado,
    modo: modoConfirmacion,
    protocolo: protocolo.cita,
    emocion: contexto.emocionDeclarada ?? resultado.emocionInferida,
    zonaActual: normalizeZone(contexto.zonaActual),
  });

  return {
    resultado,
    provisional: fuente === 'reglas',
    fuente,
    modoConfirmacion,
    protocoloId: protocolo.id,
    protocolo,
    mensaje: joinMessage(mensajePartes),
    mensajePartes,
    telemetria: {
      latenciaMs: Math.round(now() - start),
      latenciaLlmMs: Math.round(llm.latenciaLlmMs),
      fuente,
      reintentos: llm.reintentos,
      etapaFallo,
      motivoFallo,
      detalleFallo,
      ajustes: cruce?.ajustes ?? [],
      proveedor: deps.llm.name,
      modelo: deps.llm.model,
    },
  };
}
