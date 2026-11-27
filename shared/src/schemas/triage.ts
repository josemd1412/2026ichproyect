import { z } from 'zod';
import { Emotion, MissingField, RiskType, Severity } from '../domain/enums.js';

/**
 * Resultado del triage (arquitectura §5). El LLM (o el clasificador por reglas) devuelve este JSON
 * y el backend lo valida antes de usarlo. Si no es válido, se reintenta 1 vez y luego se usan reglas.
 */
export const TriageResult = z.object({
  tipo: RiskType,
  zona: z.string().nullable(), // null → el asistente pregunta la zona
  ubicacion: z.string().nullable(),
  descripcion: z.string().max(500),
  personasAfectadas: z.number().int().min(0).nullable(),
  severidad: Severity,
  esEmergencia: z.boolean(),
  confianza: z.number().min(0).max(1),
  emocionInferida: Emotion.nullable(),
  faltantes: z.array(MissingField),
});
export type TriageResult = z.infer<typeof TriageResult>;
