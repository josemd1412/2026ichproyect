import { z } from 'zod';
import {
  CorrectiveActionState,
  Emotion,
  RecognitionType,
  ReportState,
  RiskType,
  Role,
  Severity,
  TelemetryStage,
  Theme,
} from '../domain/enums.js';

/**
 * Entidades tal como viajan por la API (JSON). Siguen el modelo de datos de la arquitectura §7.
 * Las fechas viajan como cadenas ISO 8601. Campos sensibles (pinHash, qrToken) nunca se exponen.
 */

export const Id = z.string().min(1);
export const IsoDateTime = z.iso.datetime({ offset: true });

/** Usuario visible por la API (sin `pinHash` ni `qrToken`). */
export const User = z.object({
  id: Id,
  nombre: z.string().min(1),
  rol: Role,
  areaId: Id.nullable(),
});
export type User = z.infer<typeof User>;

/** Límites de la velocidad de la voz (HU-24, criterio 1: 0.8×–1.3×). */
export const TTS_RATE_MIN = 0.8;
export const TTS_RATE_MAX = 1.3;

/**
 * Consentimiento granular del primer uso (P00, RNF-09, Ley 29733). Cada permiso es independiente:
 * `voz` (usar el micrófono y guardar la transcripción), `emociones` (registrar el estado emocional
 * para adaptar el tono) y `vocabulario` (aprender las correcciones habituales). Por defecto, `false`.
 */
export const Consents = z.object({
  voz: z.boolean(),
  emociones: z.boolean(),
  vocabulario: z.boolean(),
});
export type Consents = z.infer<typeof Consents>;

/** Preferencias que el usuario puede editar (RF-02, HU-24, pantalla P09). */
export const ProfilePreferences = z.object({
  ttsRate: z.number().min(TTS_RATE_MIN).max(TTS_RATE_MAX),
  ttsVolume: z.number().min(0).max(1),
  tema: Theme,
  modoSilencio: z.boolean(),
  adaptarEmocion: z.boolean(),
  anonimoPorDefecto: z.boolean(),
  zonaHabitualId: Id.nullable(),
  turnoId: Id.nullable(),
  consentimientos: Consents,
});
export type ProfilePreferences = z.infer<typeof ProfilePreferences>;

/** Registro de emoción declarada o inferida (RF-17). Opcional y borrable (RNF-09). */
export const EmotionRecord = z.object({
  emocion: Emotion,
  origen: z.enum(['declarada', 'inferida']),
  en: IsoDateTime,
});
export type EmotionRecord = z.infer<typeof EmotionRecord>;

/** Perfil completo (arquitectura §7, PROFILE). */
export const Profile = ProfilePreferences.extend({
  userId: Id,
  palabrasPorMinuto: z.number().min(0).nullable(),
  racha: z.number().int().min(0),
  insignias: z.array(z.string()),
  emociones: z.array(EmotionRecord),
});
export type Profile = z.infer<typeof Profile>;

/** Reporte de riesgo (arquitectura §7, REPORT). */
export const Report = z.object({
  id: Id,
  autorId: Id.nullable(), // null cuando el reporte es anónimo para el rol que consulta (RF-27)
  zonaId: Id.nullable(),
  tipo: RiskType,
  ubicacion: z.string().nullable(),
  descripcion: z.string().max(500),
  transcripcion: z.string(),
  personasAfectadas: z.number().int().min(0).nullable(),
  severidadIA: Severity,
  severidadFinal: Severity.nullable(),
  confianza: z.number().min(0).max(1),
  emergencia: z.boolean(),
  anonimo: z.boolean(),
  /** true si lo clasificó el `rules-classifier` (LLM caído o sin red): "clasificación provisional". */
  provisional: z.boolean(),
  estado: ReportState,
  protocoloId: Id.nullable(),
  creadoEn: IsoDateTime,
  /** Última modificación enviada (ordena la lista de la brigada). */
  actualizadoEn: IsoDateTime.optional(),
  /** Acción pedida a la brigada, si el supervisor le asignó el reporte (solo en sus avisos). */
  accionBrigada: z.string().optional(),
});
export type Report = z.infer<typeof Report>;

/** Evento de cambio de estado (arquitectura §7, REPORT_EVENT; RNF-08). */
export const ReportEvent = z.object({
  id: Id,
  reportId: Id,
  actorId: Id.nullable(),
  deEstado: ReportState.nullable(),
  aEstado: ReportState,
  nota: z.string().nullable(),
  en: IsoDateTime,
});
export type ReportEvent = z.infer<typeof ReportEvent>;

/** Protocolo del catálogo aprobado por HSE (RF-07). Se recupera, nunca lo genera el LLM. */
export const Protocol = z.object({
  id: Id,
  codigo: z.string().min(1), // identificador citable, p. ej. "P-DER-01"
  tipo: RiskType,
  titulo: z.string().min(1),
  pasosInmediatos: z.array(z.string().min(1)).min(1),
  detalle: z.string(),
  activo: z.boolean(),
});
export type Protocol = z.infer<typeof Protocol>;

/** Acción correctiva asignada por el supervisor (RF-12). */
export const CorrectiveAction = z.object({
  id: Id,
  reportId: Id,
  responsable: z.string().min(1),
  accion: z.string().min(1),
  estado: CorrectiveActionState,
});
export type CorrectiveAction = z.infer<typeof CorrectiveAction>;

/** Término de vocabulario técnico del área o del usuario (RF-16, RF-26). */
export const VocabTerm = z.object({
  id: Id,
  termino: z.string().min(1),
  normalizado: z.string().min(1),
  frecuencia: z.number().int().min(0),
  areaId: Id.nullable(),
});
export type VocabTerm = z.infer<typeof VocabTerm>;

/** Reconocimiento positivo (RF-18). */
export const Recognition = z.object({
  id: Id,
  userId: Id,
  tipo: RecognitionType,
  deUserId: Id.nullable(),
  mensaje: z.string().nullable(),
  en: IsoDateTime,
});
export type Recognition = z.infer<typeof Recognition>;

/**
 * Evento de telemetría que envía el cliente (D14, HU-26). Es estricto: rechaza cualquier campo
 * adicional para no filtrar identificadores personales (RNF-09). Solo lleva `sesionAnonima`.
 */
export const TelemetryEventInput = z.strictObject({
  sesionAnonima: z.string().min(1),
  reportId: Id.nullable(),
  etapa: TelemetryStage,
  fallo: z.boolean(),
  latenciaMs: z.number().int().min(0),
  turno: z.number().int().min(0),
  confianza: z.number().min(0).max(1).nullable(),
  /** Grupo declarado solo en sesiones de auditoría de equidad del ASR (RNF-20). */
  grupoAuditoria: z.string().min(1).nullable(),
  /** El usuario interrumpió al asistente (RF-28). */
  bargeIn: z.boolean().optional(),
  /**
   * WER ya calculado por el cliente para una frase guionada (0 = perfecto; puede pasar de 1 con
   * inserciones). Solo en eventos `asr` de sesiones de auditoría (`grupoAuditoria` no nulo, RNF-20).
   */
  wer: z.number().min(0).max(10).optional(),
  /**
   * Alternativa a `wer`: la frase guionada de la auditoría y lo que reconoció el ASR. El servidor
   * calcula el WER y **descarta los textos** (no se guardan, RNF-09). Mismas reglas que `wer`.
   */
  werMuestra: z
    .strictObject({
      referencia: z.string().min(1).max(500),
      hipotesis: z.string().max(500),
    })
    .optional(),
  en: IsoDateTime,
});
export type TelemetryEventInput = z.infer<typeof TelemetryEventInput>;

/** Evento de telemetría persistido (arquitectura §7, TELEMETRY_EVENT). */
export const TelemetryEvent = TelemetryEventInput.extend({ id: Id });
export type TelemetryEvent = z.infer<typeof TelemetryEvent>;
