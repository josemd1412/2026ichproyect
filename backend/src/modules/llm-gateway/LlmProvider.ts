/**
 * Contrato del gateway LLM (arquitectura §5, D6 y RF-23).
 *
 * El gateway solo transporta: envía el prompt y devuelve el JSON parseado. La validación con Zod,
 * el reintento y el respaldo por reglas los hace quien llama (BE6, triage).
 */
import type { LlmProviderName } from '../../config/env';

export type { LlmProviderName };

/** Tiempo máximo por defecto de una llamada al LLM (presupuesto de latencia, guía de voz §1.1). */
export const DEFAULT_LLM_TIMEOUT_MS = 8000;

export interface CompleteJsonInput {
  /** Prompt del sistema (rol, reglas de severidad, vocabulario). */
  system: string;
  /** Mensaje del usuario (transcripción). */
  user: string;
  /** JSON Schema de la salida esperada (por ejemplo, `z.toJSONSchema(TriageResult)`). */
  jsonSchema: object;
  /** Tiempo máximo en milisegundos; por defecto `DEFAULT_LLM_TIMEOUT_MS`. */
  timeoutMs?: number;
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  /** Modelo efectivo que usa el adaptador (vacío en `mock`). */
  readonly model: string;
  /**
   * Devuelve el JSON que generó el modelo, ya parseado pero sin validar.
   * Lanza `LlmTimeoutError` si se excede el tiempo y `LlmProviderError` ante errores de red o de formato.
   */
  completeJson(input: CompleteJsonInput): Promise<unknown>;
  /** `true` si el proveedor está disponible. Nunca lanza. */
  health(): Promise<boolean>;
}
