import { z } from 'zod';
import {
  ConfirmationMode,
  ReportState,
  RiskType,
  Severity,
  TelemetryStage,
  VoidReason,
} from '../domain/enums.js';
import {
  Consents,
  CorrectiveAction,
  Id,
  IsoDateTime,
  Profile,
  ProfilePreferences,
  Protocol,
  Recognition,
  Report,
  TelemetryEventInput,
  User,
  VocabTerm,
} from '../schemas/entities.js';
import { TriageResult } from '../schemas/triage.js';

/**
 * Esquemas de request y response de la API REST (arquitectura §8).
 * El objeto `apiContract` (en `contract.ts`) relaciona cada método + ruta con estos esquemas.
 */

const optionalNote = z.string().max(500).optional();
/** Convierte `"1"`, `"true"`, `"0"` y `"false"` de la query string en booleano. */
const queryBoolean = z
  .enum(['1', '0', 'true', 'false'])
  .transform((v) => v === '1' || v === 'true');
const atLeastOneField = (value: object) => Object.keys(value).length > 0;

// ── Comunes ────────────────────────────────────────────────────────────────

export const IdParams = z.object({ id: Id });
export type IdParams = z.infer<typeof IdParams>;

/** Body vacío. Fastify entrega `null` cuando un POST no trae body, por eso se acepta `null`. */
export const EmptyBody = z.object({}).nullish();

export const ApiError = z.object({
  error: z.string(),
  mensaje: z.string(),
  detalles: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiError>;

export const ReportResponse = z.object({ report: Report });
export type ReportResponse = z.infer<typeof ReportResponse>;

export const ReportListResponse = z.object({ reports: z.array(Report) });
export type ReportListResponse = z.infer<typeof ReportListResponse>;

// ── Auth (RF-01) ───────────────────────────────────────────────────────────

export const AuthPinRequest = z.object({
  /** Código del fotocheck del usuario (por ejemplo `OP001`), no el id interno de la base. */
  userId: Id.describe('Código del fotocheck, por ejemplo OP001'),
  pin: z.string().regex(/^\d{4}$/, 'El PIN tiene 4 dígitos'),
});
export type AuthPinRequest = z.infer<typeof AuthPinRequest>;

export const AuthQrRequest = z.object({ qrToken: z.string().min(1) });
export type AuthQrRequest = z.infer<typeof AuthQrRequest>;

/**
 * Sala asignada al iniciar sesión: zona habitual × turno del perfil (RF-13, HU-01 criterio 4).
 * El canal de Socket.IO es `room:{slug}`. Es `null` si el perfil no tiene zona y turno (HSE, admin).
 */
export const AssignedRoom = z.object({
  id: Id,
  slug: z.string().min(1),
  zonaId: Id,
  zonaNombre: z.string(),
  turnoId: Id,
  turnoNombre: z.string(),
});
export type AssignedRoom = z.infer<typeof AssignedRoom>;

export const AuthResponse = z.object({
  /** JWT `{ sub, role }` con expiración; se envía como `Authorization: Bearer <token>`. */
  token: z.string().min(1),
  /** Momento en que vence el token (ISO 8601). */
  expiraEn: IsoDateTime,
  user: User,
  profile: Profile,
  sala: AssignedRoom.nullable(),
});
export type AuthResponse = z.infer<typeof AuthResponse>;

// ── Perfil (RF-02, HU-24) ──────────────────────────────────────────────────

export const ProfileResponse = z.object({ user: User, profile: Profile });
export type ProfileResponse = z.infer<typeof ProfileResponse>;

export const ProfilePatchRequest = ProfilePreferences.partial()
  .extend({
    // Cada consentimiento se cambia por separado; los que no se envían se conservan (RNF-09).
    consentimientos: Consents.partial().optional(),
    borrarEmociones: z.literal(true).optional(), // RNF-09: emociones borrables
  })
  .refine(atLeastOneField, 'Indica al menos un campo');
export type ProfilePatchRequest = z.infer<typeof ProfilePatchRequest>;

// ── Reportes del operario (RF-05 a RF-10, RF-15, RF-25, RF-27) ────────────

export const DraftRequest = z.object({
  texto: z.string().trim().min(1).max(2000),
  zonaActual: Id.nullable().optional(),
  anonimo: z.boolean().optional(),
  /** Id generado en el celular para que la cola offline (FE6, RF-20) reintente sin duplicar. */
  clientId: z.string().trim().min(1).max(100).optional(),
  /**
   * Duración del audio dictado, en milisegundos (opcional). Con ella el backend mide las palabras
   * por minuto del perfil (RF-16, HU-11 criterio 3). El audio no se guarda (RNF-09).
   */
  duracionAudioMs: z.number().int().min(0).max(600_000).optional(),
});
export type DraftRequest = z.infer<typeof DraftRequest>;

export const DraftResponse = z.object({
  report: Report,
  triage: TriageResult,
  protocolo: Protocol.nullable(),
  /** Mensaje del asistente (resumen) que se lee por TTS. */
  mensaje: z.string(),
  confirmacion: ConfirmationMode,
  /** true si se usó el `rules-classifier` en lugar del LLM. */
  provisional: z.boolean(),
});
export type DraftResponse = z.infer<typeof DraftResponse>;

/** Corrección de campos por voz ("la zona es 4", RF-09). Al menos un campo. */
export const ReportPatchRequest = z
  .object({
    tipo: RiskType,
    zonaId: Id,
    ubicacion: z.string().max(200).nullable(),
    descripcion: z.string().min(1).max(500),
    personasAfectadas: z.number().int().min(0).nullable(),
    anonimo: z.boolean(),
  })
  .partial()
  .refine(atLeastOneField, 'Indica al menos un campo');
export type ReportPatchRequest = z.infer<typeof ReportPatchRequest>;

export const ReportPatchResponse = z.object({
  report: Report,
  mensaje: z.string(),
  confirmacion: ConfirmationMode,
});
export type ReportPatchResponse = z.infer<typeof ReportPatchResponse>;

export const ConfirmResponse = z.object({
  report: Report,
  reconocimiento: z.object({
    mensaje: z.string(),
    racha: z.number().int().min(0),
    insigniasNuevas: z.array(z.string()),
  }),
  /** Momento hasta el que se puede deshacer (RF-25). */
  deshacerHasta: IsoDateTime,
});
export type ConfirmResponse = z.infer<typeof ConfirmResponse>;

export const EmergencyRequest = z.object({
  texto: z.string().max(2000).optional(),
  zonaActual: Id.nullable().optional(),
  ubicacion: z.string().max(200).nullable().optional(),
});
export type EmergencyRequest = z.infer<typeof EmergencyRequest>;

export const EmergencyResponse = z.object({
  report: Report,
  protocolo: Protocol.nullable(),
  /** Instrucciones de autoprotección (RF-10). */
  instrucciones: z.array(z.string()).min(1),
});
export type EmergencyResponse = z.infer<typeof EmergencyResponse>;

export const MyReportsQuery = z.object({
  mine: queryBoolean.optional(),
  estado: ReportState.optional(),
});
export type MyReportsQuery = z.infer<typeof MyReportsQuery>;

// ── Catálogo de zonas y turnos (FE5) ───────────────────────────────────────

/** `GET /api/zones?areaId=…`: sin `areaId`, el área del usuario (o todas si no tiene área). */
export const ZonesQuery = z.object({ areaId: Id.optional() });
export type ZonesQuery = z.infer<typeof ZonesQuery>;

export const ZoneItem = z.object({ id: Id, nombre: z.string().min(1), areaId: Id });
export type ZoneItem = z.infer<typeof ZoneItem>;

export const ShiftItem = z.object({
  id: Id,
  nombre: z.string().min(1),
  /** Hora local `HH:mm`. */
  horaInicio: z.string(),
  horaFin: z.string(),
});
export type ShiftItem = z.infer<typeof ShiftItem>;

export const ZonesResponse = z.object({
  zonas: z.array(ZoneItem),
  turnos: z.array(ShiftItem),
  /** Supervisor de la sala actual del usuario, para nombrarlo en los acuses (HU-09). */
  supervisor: z.object({ id: Id, nombre: z.string().min(1) }).nullable(),
});
export type ZonesResponse = z.infer<typeof ZonesResponse>;

// ── Supervisor (RF-11 a RF-14, RF-18) ─────────────────────────────────────

export const RoomIdParams = z.object({ id: z.string().min(1) });
export type RoomIdParams = z.infer<typeof RoomIdParams>;

export const RoomReportsQuery = z.object({
  estado: ReportState.optional(),
  severidad: Severity.optional(),
  tipo: RiskType.optional(),
  zonaId: Id.optional(),
});
export type RoomReportsQuery = z.infer<typeof RoomReportsQuery>;

export const AckRequest = z
  .object({ nota: optionalNote, severidadFinal: Severity.optional() })
  .optional();
export type AckRequest = z.infer<typeof AckRequest>;

export const AssignRequest = z.object({
  responsable: z.string().min(1).max(120),
  accion: z.string().min(1).max(500),
  nota: optionalNote,
});
export type AssignRequest = z.infer<typeof AssignRequest>;

export const AssignResponse = z.object({ report: Report, accion: CorrectiveAction });
export type AssignResponse = z.infer<typeof AssignResponse>;

export const CloseRequest = z
  .object({ nota: optionalNote, severidadFinal: Severity.optional() })
  .optional();
export type CloseRequest = z.infer<typeof CloseRequest>;

export const VoidRequest = z.object({ motivo: VoidReason, nota: optionalNote });
export type VoidRequest = z.infer<typeof VoidRequest>;

export const RecognizeRequest = z.object({ mensaje: z.string().max(280).optional() }).optional();
export type RecognizeRequest = z.infer<typeof RecognizeRequest>;

export const RecognizeResponse = z.object({ recognition: Recognition });
export type RecognizeResponse = z.infer<typeof RecognizeResponse>;

// ── Reconocimiento del operario (BE10; HU-13, HU-18, RF-18) ───────────────

/** Insignia obtenida (nivel reflexivo de Norman). `id` es el que guarda `Profile.insignias`. */
export const Badge = z.object({
  /** `ojo-de-halcon`, `primer-aviso`, `respaldo-del-equipo` o `guardian-zona:{zonaId}`. */
  id: z.string().min(1),
  /** Nombre para mostrar y leer en voz alta ("Guardián de la zona 1"). */
  nombre: z.string().min(1),
  descripcion: z.string().min(1),
  en: IsoDateTime,
});
export type Badge = z.infer<typeof Badge>;

/** P09 (operario) y S03 (supervisor): insignias y reconocimientos recibidos, del más reciente. */
export const RecognitionsResponse = z.object({
  /** Reportes válidos enviados en los últimos 7 días (racha semanal; nunca se "pierde"). */
  racha: z.number().int().min(0),
  insignias: z.array(Badge),
  reconocimientos: z.array(Recognition),
});
export type RecognitionsResponse = z.infer<typeof RecognitionsResponse>;

/** Resumen reflexivo del turno (HU-13, criterio 3). Sin mensajes de culpa si no hubo reportes. */
export const ShiftSummaryResponse = z.object({
  /** Frase para leer en voz alta, ≤ 12 palabras ("Hoy tus 2 reportes ayudaron a cerrar 1 riesgo."). */
  mensaje: z.string().min(1),
  /** Inicio del turno considerado (UTC). */
  desde: IsoDateTime,
  reportes: z.number().int().min(0),
  cerrados: z.number().int().min(0),
  reconocimientos: z.number().int().min(0),
  racha: z.number().int().min(0),
});
export type ShiftSummaryResponse = z.infer<typeof ShiftSummaryResponse>;

// ── Analytics (RF-24, HSE) ─────────────────────────────────────────────────

/** Sin `from`/`to`, el backend usa los últimos 30 días (hora del sitio, UTC−5). */
export const AnalyticsQuery = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  zonaId: Id.optional(),
  turnoId: Id.optional(),
});
export type AnalyticsQuery = z.infer<typeof AnalyticsQuery>;

const CountBy = <K extends z.ZodType<string>>(key: K) =>
  z.array(z.object({ clave: key, total: z.number().int().min(0) }));

export const AnalyticsResponse = z.object({
  desde: z.iso.date(),
  hasta: z.iso.date(),
  total: z.number().int().min(0),
  porSeveridad: CountBy(Severity),
  porTipo: CountBy(RiskType),
  porZona: CountBy(z.string()),
  porTurno: CountBy(z.string()),
  porEstado: CountBy(ReportState),
  emergencias: z.number().int().min(0),
  /** Tiempo medio desde ENVIADO hasta RECIBIDO, en segundos. */
  tiempoMedioAcuseS: z.number().min(0).nullable(),
  /** Tiempo medio desde ENVIADO hasta CERRADO, en minutos. */
  tiempoMedioCierreMin: z.number().min(0).nullable(),
  /** Mediana del tiempo desde ENVIADO hasta CERRADO, en minutos. */
  tiempoMedianaCierreMin: z.number().min(0).nullable(),
  /** Reportes cerrados que entran en el cálculo de los tiempos de cierre. */
  cerrados: z.number().int().min(0),
  /**
   * Precisión de la IA frente al experto (plan de evaluación §3, RF-06): se comparan la severidad
   * original de la IA y la final que fijó el supervisor, solo en reportes con `severidadFinal`.
   */
  precisionIA: z.object({
    /** Reportes con severidad final definida. */
    evaluados: z.number().int().min(0),
    coincidencias: z.number().int().min(0),
    /** Porcentaje 0–100; `null` si no hay reportes evaluados. */
    porcentaje: z.number().min(0).max(100).nullable(),
    /** Matriz de confusión 3×3: una celda por par (severidad IA, severidad final). */
    matriz: z.array(z.object({ ia: Severity, final: Severity, total: z.number().int().min(0) })),
  }),
  /** Reportes clasificados por el respaldo de reglas (`provisional` o `fuenteTriage = reglas`). */
  clasificadosPorReglas: z.number().int().min(0),
  /** Porcentaje 0–100 de `clasificadosPorReglas` sobre `total`; `null` si no hay reportes. */
  porcentajeReglas: z.number().min(0).max(100).nullable(),
  /** Reportes por día (hora de Perú), con los días sin reportes en 0. */
  serieDiaria: z.array(z.object({ fecha: z.iso.date(), total: z.number().int().min(0) })),
});
export type AnalyticsResponse = z.infer<typeof AnalyticsResponse>;

/** El CSV se devuelve como texto (`text/csv`). */
export const CsvResponse = z.string();

// ── Catálogos (RF-26, HSE) ─────────────────────────────────────────────────

export const ProtocolCreateRequest = Protocol.omit({ id: true });
export type ProtocolCreateRequest = z.infer<typeof ProtocolCreateRequest>;

export const ProtocolUpdateRequest = ProtocolCreateRequest.partial().refine(
  atLeastOneField,
  'Indica al menos un campo',
);
export type ProtocolUpdateRequest = z.infer<typeof ProtocolUpdateRequest>;

export const ProtocolListQuery = z.object({
  tipo: RiskType.optional(),
  activo: queryBoolean.optional(),
});
export type ProtocolListQuery = z.infer<typeof ProtocolListQuery>;

export const ProtocolResponse = z.object({ protocol: Protocol });
export const ProtocolListResponse = z.object({ protocols: z.array(Protocol) });

export const VocabCreateRequest = VocabTerm.omit({ id: true, frecuencia: true }).extend({
  frecuencia: z.number().int().min(0).optional(),
});
export type VocabCreateRequest = z.infer<typeof VocabCreateRequest>;

export const VocabUpdateRequest = VocabCreateRequest.partial().refine(
  atLeastOneField,
  'Indica al menos un campo',
);
export type VocabUpdateRequest = z.infer<typeof VocabUpdateRequest>;

export const VocabListQuery = z.object({ areaId: Id.optional() });
export type VocabListQuery = z.infer<typeof VocabListQuery>;

export const VocabResponse = z.object({ term: VocabTerm });
export const VocabListResponse = z.object({ terms: z.array(VocabTerm) });

export const DeletedResponse = z.object({ ok: z.literal(true) });

// ── Voz: STT opcional con Whisper ──────────────────────────────────────────

/** El audio llega como `multipart/form-data` (campo `audio`); no se persiste (RNF-09). */
export const SttResponse = z.object({
  texto: z.string(),
  confianza: z.number().min(0).max(1).nullable(),
});
export type SttResponse = z.infer<typeof SttResponse>;

// ── Telemetría (D14, HU-26, RNF-19, RNF-20) ────────────────────────────────

export const TelemetryRequest = z.object({
  eventos: z.array(TelemetryEventInput).min(1).max(100),
});
export type TelemetryRequest = z.infer<typeof TelemetryRequest>;

export const TelemetryResponse = z.object({ aceptados: z.number().int().min(0) });
export type TelemetryResponse = z.infer<typeof TelemetryResponse>;

export const TelemetrySummaryQuery = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export type TelemetrySummaryQuery = z.infer<typeof TelemetrySummaryQuery>;

export const TelemetrySummaryResponse = z.object({
  totalEventos: z.number().int().min(0),
  totalDialogos: z.number().int().min(0),
  fallosPorEtapa: z.array(
    z.object({
      etapa: TelemetryStage,
      fallos: z.number().int().min(0),
      total: z.number().int().min(0),
    }),
  ),
  turnosPromedioPorDialogo: z.number().min(0).nullable(),
  latenciaP90Ms: z.array(z.object({ etapa: TelemetryStage, p90: z.number().min(0).nullable() })),
  werPorGrupo: z.array(
    z.object({
      grupo: z.string(),
      wer: z.number().min(0),
      muestras: z.number().int().min(0),
    }),
  ),
  bargeIns: z.number().int().min(0),
});
export type TelemetrySummaryResponse = z.infer<typeof TelemetrySummaryResponse>;

// ── Health ─────────────────────────────────────────────────────────────────

/** Estado de un componente según el registro de health checks del backend (B3). */
export const HealthComponentStatus = z.enum(['ok', 'down', 'unknown']);
export type HealthComponentStatus = z.infer<typeof HealthComponentStatus>;

export const HealthResponse = z.object({
  status: z.enum(['ok', 'degraded']),
  db: HealthComponentStatus,
  llm: z.object({
    provider: z.enum(['anthropic', 'ollama', 'mock']),
    status: HealthComponentStatus,
  }),
  version: z.string().optional(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
