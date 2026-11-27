/**
 * Prompt del sistema y JSON Schema del triage (arquitectura §5, guía de voz §2 y §2.1).
 *
 * El prompt es corto a propósito: con el modelo local en CPU cada token de entrada cuenta en la
 * latencia (RNF-05). Los protocolos no se mencionan al modelo: se recuperan del catálogo después
 * (RAG ligero, RF-07), así que el modelo no tiene de dónde inventarlos.
 */
import { RISK_TYPES, TriageResult, type VocabularyTerm } from '@safemine/shared';
import { z } from 'zod';

/** JSON Schema de la salida esperada, derivado del esquema Zod compartido (B2). */
export const TRIAGE_JSON_SCHEMA: object = z.toJSONSchema(TriageResult);

export interface PromptContext {
  /** Zonas válidas del área (por ejemplo, `['1', '2', '3']`). */
  zonasValidas: readonly string[];
  /** Vocabulario del área y del usuario ya combinado (RF-16). */
  vocabulario: readonly VocabularyTerm[];
}

/** Arma el prompt del sistema. Determinista: el mismo contexto produce el mismo texto (RNF-18). */
export function buildSystemPrompt(ctx: PromptContext): string {
  const lines = [
    'Eres Safe, asistente de seguridad en minería y construcción.',
    'Convierte el reporte hablado de un operario en el JSON pedido. Responde solo JSON.',
    `Tipos válidos: ${RISK_TYPES.join(', ')}.`,
    'Severidad:',
    '- rojo: riesgo inminente para la vida o emergencia (herido, fuego, gas, derrumbe).',
    '- ambar: puede causar una lesión si no se actúa en el turno (derrame, cable expuesto).',
    '- verde: condición menor (desorden, señal dañada).',
    'esEmergencia = true solo si hay una persona herida o atrapada, o fuego, gas o derrumbe en curso.',
    ctx.zonasValidas.length > 0
      ? `Zonas válidas: ${ctx.zonasValidas.join(', ')}. Usa solo el número o código de la zona.`
      : 'Usa solo el número o código de la zona que diga el operario.',
    'Reglas:',
    '- No inventes zonas: si no dice una zona válida, zona = null y agrega "zona" a faltantes.',
    '- No inventes protocolos ni instrucciones; no los incluyas.',
    '- ubicacion: el lugar puntual dentro de la zona (por ejemplo, "chute"), o null.',
    '- descripcion: resumen fiel y breve de lo que dijo.',
    '- confianza: número entre 0 y 1.',
    '- personasAfectadas: número o null. emocionInferida: calma, apuro, estres, miedo o null.',
  ];
  if (ctx.vocabulario.length > 0) {
    const terms = ctx.vocabulario.map((v) => `"${v.termino}" = ${v.tipo}`).join('; ');
    lines.push(`Vocabulario del área: ${terms}.`);
  }
  return lines.join('\n');
}
