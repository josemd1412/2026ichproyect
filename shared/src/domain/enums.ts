import { z } from 'zod';

/**
 * Enums del dominio de SafeMine Hands-Free.
 * Cada enum se exporta como esquema Zod (para validar) y como tipo TypeScript (para tipar).
 * Fuente: arquitectura.md §5 (TriageResult) y §7 (modelo de datos).
 */

/** Tipos de riesgo válidos (arquitectura §5). */
export const RISK_TYPES = [
  'derrame',
  'caida_objetos',
  'derrumbe',
  'incendio',
  'electrico',
  'gas',
  'acto_inseguro',
  'condicion_insegura',
  'epp_faltante',
  'persona_herida',
  'otro',
] as const;
export const RiskType = z.enum(RISK_TYPES);
export type RiskType = z.infer<typeof RiskType>;

/** Severidad en semáforo: verde = bajo, ámbar = medio, rojo = alto o emergencia (RF-06). */
export const SEVERITIES = ['verde', 'ambar', 'rojo'] as const;
export const Severity = z.enum(SEVERITIES);
export type Severity = z.infer<typeof Severity>;

/** Estados del reporte (arquitectura §7). Las transiciones válidas están en `report-state.ts`. */
export const REPORT_STATES = [
  'BORRADOR',
  'ENVIADO',
  'RECIBIDO',
  'EN_ATENCION',
  'CERRADO',
  'ANULADO',
] as const;
export const ReportState = z.enum(REPORT_STATES);
export type ReportState = z.infer<typeof ReportState>;

/**
 * Roles de usuario (RF-01). `brigada` es la brigada de emergencia (stakeholder secundario, recibe las
 * alertas rojas). `admin` es soporte técnico (HU-21, CU-11), no un stakeholder.
 */
export const ROLES = ['operario', 'supervisor', 'hse', 'brigada', 'admin'] as const;
export const Role = z.enum(ROLES);
export type Role = z.infer<typeof Role>;

/** Etapas del pipeline VUI que mide la telemetría (D14, HU-26). */
export const TELEMETRY_STAGES = ['asr', 'llm', 'logica'] as const;
export const TelemetryStage = z.enum(TELEMETRY_STAGES);
export type TelemetryStage = z.infer<typeof TelemetryStage>;

/** Emociones declaradas o inferidas (RF-17, arquitectura §5). */
export const EMOTIONS = ['calma', 'apuro', 'estres', 'miedo'] as const;
export const Emotion = z.enum(EMOTIONS);
export type Emotion = z.infer<typeof Emotion>;

/** Campos que el triage puede reportar como faltantes (arquitectura §5). */
export const MISSING_FIELDS = ['zona', 'tipo', 'descripcion'] as const;
export const MissingField = z.enum(MISSING_FIELDS);
export type MissingField = z.infer<typeof MissingField>;

/** Temas visuales (report §2.3 y RNF-03): oscuro, claro y sol directo. */
export const THEMES = ['oscuro', 'claro', 'sol'] as const;
export const Theme = z.enum(THEMES);
export type Theme = z.infer<typeof Theme>;

/** Modos de confirmación según el riesgo (guía de voz §4, RF-08). */
export const CONFIRMATION_MODES = ['implicita', 'explicita', 'aclaracion', 'ninguna'] as const;
export const ConfirmationMode = z.enum(CONFIRMATION_MODES);
export type ConfirmationMode = z.infer<typeof ConfirmationMode>;

/** Motivos de anulación (arquitectura §7): deshacer, falsa alarma o duplicado. */
export const VOID_REASONS = ['deshacer', 'falsa_alarma', 'duplicado'] as const;
export const VoidReason = z.enum(VOID_REASONS);
export type VoidReason = z.infer<typeof VoidReason>;

/** Estados de una acción correctiva asignada por el supervisor (RF-12). */
export const CORRECTIVE_ACTION_STATES = ['pendiente', 'en_curso', 'completada'] as const;
export const CorrectiveActionState = z.enum(CORRECTIVE_ACTION_STATES);
export type CorrectiveActionState = z.infer<typeof CorrectiveActionState>;

/** Tipos de reconocimiento (RF-18): del supervisor, por racha o por insignia. */
export const RECOGNITION_TYPES = ['supervisor', 'racha', 'insignia'] as const;
export const RecognitionType = z.enum(RECOGNITION_TYPES);
export type RecognitionType = z.infer<typeof RecognitionType>;
