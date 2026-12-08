import { z } from 'zod';
import { Severity, type Role } from '../domain/enums.js';
import { Id } from '../schemas/entities.js';
import * as S from './schemas.js';

/**
 * Contrato de la API REST (arquitectura §8). Única fuente para backend (registro de rutas y
 * validación) y frontend (cliente tipado). Las rutas usan la sintaxis de Fastify (`:id`) y
 * llevan el prefijo `/api`.
 */

export const API_PREFIX = '/api';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** Quién puede llamar al endpoint: `publico` (sin JWT), `todos` (con JWT) o una lista de roles. */
export type EndpointAccess = 'publico' | 'todos' | readonly Role[];

export interface EndpointDef {
  method: HttpMethod;
  path: `${typeof API_PREFIX}/${string}`;
  access: EndpointAccess;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
  /** Por defecto `application/json`. */
  requestContentType?: 'application/json' | 'multipart/form-data';
  /** Por defecto `application/json`. */
  responseContentType?: 'application/json' | 'text/csv';
}

const endpoint = <const T extends EndpointDef>(def: T): T => def;

const HSE = ['hse'] as const;
/** Indicadores y telemetría: HSE y administrador (la ruta del backend admite ambos). */
const HSE_ADMIN = ['hse', 'admin'] as const;
const OPERARIO = ['operario'] as const;
/** Gestión de alertas (BE8): el supervisor y el ingeniero HSE. */
const SUPERVISION = ['supervisor', 'hse'] as const;
/** El acuse "Recibido" también lo puede dar la brigada (RF-11). */
const ACK = ['supervisor', 'hse', 'brigada'] as const;

// ── Esquemas agregados por BE8 ─────────────────────────────────────────────

/** `assign` también permite ajustar la severidad final (HU-16, criterio 2). */
export const AssignWithSeverityRequest = S.AssignRequest.extend({
  severidadFinal: Severity.optional(),
});
export type AssignWithSeverityRequest = z.infer<typeof AssignWithSeverityRequest>;

/**
 * EVF.6: el supervisor (o HSE) fija la severidad final al instante, sin cambiar el estado
 * (HU-16, criterio 2; RNF-11). La severidad original de la IA se conserva.
 */
export const SeverityChangeRequest = z.object({
  severidadFinal: Severity,
  nota: z.string().max(500).optional(),
});
export type SeverityChangeRequest = z.infer<typeof SeverityChangeRequest>;

/** Completa la descripción de una emergencia propia cuando el operario habla después (CU-04, paso 6). */
export const EmergencyDetailsRequest = z.object({
  texto: z.string().trim().min(1).max(2000),
  ubicacion: z.string().max(200).nullable().optional(),
  personasAfectadas: z.number().int().min(0).nullable().optional(),
});
export type EmergencyDetailsRequest = z.infer<typeof EmergencyDetailsRequest>;

/** Aviso de ayuda del operario a su sala (RF-19, CU-06 paso 4b). */
export const HelpRequest = z.object({ mensaje: z.string().trim().max(280).optional() }).nullish();
export type HelpRequest = z.infer<typeof HelpRequest>;

export const HelpResponse = z.object({
  enviado: z.literal(true),
  /** Canal de la sala que recibió el aviso (`room:{slug}`). */
  room: z.string().min(1),
  salaId: Id,
});
export type HelpResponse = z.infer<typeof HelpResponse>;

export const apiContract = {
  // Auth
  authPin: endpoint({
    method: 'POST',
    path: '/api/auth/pin',
    access: 'publico',
    body: S.AuthPinRequest,
    response: S.AuthResponse,
  }),
  authQr: endpoint({
    method: 'POST',
    path: '/api/auth/qr',
    access: 'publico',
    body: S.AuthQrRequest,
    response: S.AuthResponse,
  }),

  // Perfil
  getProfile: endpoint({
    method: 'GET',
    path: '/api/me/profile',
    access: 'todos',
    response: S.ProfileResponse,
  }),
  patchProfile: endpoint({
    method: 'PATCH',
    path: '/api/me/profile',
    access: 'todos',
    body: S.ProfilePatchRequest,
    response: S.ProfileResponse,
  }),
  // "Lo que aprendí de ti" (HU-11, criterio 4): vocabulario personal aprendido, ver y borrar.
  listMyVocab: endpoint({
    method: 'GET',
    path: '/api/me/vocab',
    access: 'todos',
    response: S.VocabListResponse,
  }),
  deleteMyVocab: endpoint({
    method: 'DELETE',
    path: '/api/me/vocab/:id',
    access: 'todos',
    params: S.IdParams,
    response: S.DeletedResponse,
  }),

  // Reconocimiento (BE10; HU-13, HU-18)
  /** P09: racha semanal, insignias y reconocimientos propios. */
  myRecognitions: endpoint({
    method: 'GET',
    path: '/api/me/recognitions',
    access: 'todos',
    response: S.RecognitionsResponse,
  }),
  /** HU-13, criterio 3: resumen reflexivo del turno (se lee al cerrar sesión). */
  shiftSummary: endpoint({
    method: 'GET',
    path: '/api/me/shift-summary',
    access: 'todos',
    response: S.ShiftSummaryResponse,
  }),
  /** HU-18, criterio 2: el supervisor ve las insignias de un operario (S03). */
  userRecognitions: endpoint({
    method: 'GET',
    path: '/api/users/:id/recognitions',
    access: SUPERVISION,
    params: S.IdParams,
    response: S.RecognitionsResponse,
  }),

  // Reportes del operario
  createDraft: endpoint({
    method: 'POST',
    path: '/api/reports/draft',
    access: OPERARIO,
    body: S.DraftRequest,
    response: S.DraftResponse,
  }),
  patchReport: endpoint({
    method: 'PATCH',
    path: '/api/reports/:id',
    access: OPERARIO,
    params: S.IdParams,
    body: S.ReportPatchRequest,
    response: S.ReportPatchResponse,
  }),
  confirmReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/confirm',
    access: OPERARIO,
    params: S.IdParams,
    body: S.EmptyBody,
    response: S.ConfirmResponse,
  }),
  undoReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/undo',
    access: OPERARIO,
    params: S.IdParams,
    body: S.EmptyBody,
    response: S.ReportResponse,
  }),
  /** CU-02 paso 9b: el autor descarta su borrador (BORRADOR → ANULADO). */
  cancelReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/cancel',
    access: OPERARIO,
    params: S.IdParams,
    body: S.EmptyBody,
    response: S.ReportResponse,
  }),
  emergency: endpoint({
    method: 'POST',
    path: '/api/reports/emergency',
    access: OPERARIO,
    body: S.EmergencyRequest,
    response: S.EmergencyResponse,
  }),
  /** CU-04 paso 6: agrega la descripción a una emergencia propia ya enviada. */
  completeEmergency: endpoint({
    method: 'PATCH',
    path: '/api/reports/:id/emergency',
    access: OPERARIO,
    params: S.IdParams,
    body: EmergencyDetailsRequest,
    response: S.ReportResponse,
  }),
  /** RF-19, CU-06 paso 4b: avisa al supervisor de la sala del operario (`help:request`). */
  helpRequest: endpoint({
    method: 'POST',
    path: '/api/rooms/me/help',
    access: OPERARIO,
    body: HelpRequest,
    response: HelpResponse,
  }),
  listReports: endpoint({
    method: 'GET',
    path: '/api/reports',
    access: OPERARIO,
    query: S.MyReportsQuery,
    response: S.ReportListResponse,
  }),

  // Catálogo de zonas y turnos del área (FE5): el cliente no conoce todas las zonas.
  listZones: endpoint({
    method: 'GET',
    path: '/api/zones',
    access: 'todos',
    query: S.ZonesQuery,
    response: S.ZonesResponse,
  }),

  // Supervisor
  roomReports: endpoint({
    method: 'GET',
    path: '/api/rooms/:id/reports',
    // La brigada pide `:id = brigada` y recibe las alertas de peligro de todas las salas (RF-11).
    access: ACK,
    params: S.RoomIdParams,
    query: S.RoomReportsQuery,
    response: S.ReportListResponse,
  }),
  ackReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/ack',
    access: ACK,
    params: S.IdParams,
    body: S.AckRequest,
    response: S.ReportResponse,
  }),
  assignReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/assign',
    access: SUPERVISION,
    params: S.IdParams,
    body: AssignWithSeverityRequest,
    response: S.AssignResponse,
  }),
  closeReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/close',
    access: SUPERVISION,
    params: S.IdParams,
    body: S.CloseRequest,
    response: S.ReportResponse,
  }),
  voidReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/void',
    access: SUPERVISION,
    params: S.IdParams,
    body: S.VoidRequest,
    response: S.ReportResponse,
  }),
  /** EVF.6: guarda la severidad final sin cambiar el estado (409 en BORRADOR, CERRADO o ANULADO). */
  changeSeverity: endpoint({
    method: 'PATCH',
    path: '/api/reports/:id/severity',
    access: SUPERVISION,
    params: S.IdParams,
    body: SeverityChangeRequest,
    response: S.ReportResponse,
  }),
  /** HU-18, CU-08: el supervisor (o HSE) reconoce el reporte; idempotente por supervisor y reporte. */
  recognizeReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/recognize',
    access: SUPERVISION,
    params: S.IdParams,
    body: S.RecognizeRequest,
    response: S.RecognizeResponse,
  }),

  // Analytics (HSE)
  analytics: endpoint({
    method: 'GET',
    path: '/api/analytics',
    access: HSE_ADMIN,
    query: S.AnalyticsQuery,
    response: S.AnalyticsResponse,
  }),
  analyticsExportCsv: endpoint({
    method: 'GET',
    path: '/api/analytics/export.csv',
    access: HSE_ADMIN,
    query: S.AnalyticsQuery,
    response: S.CsvResponse,
    responseContentType: 'text/csv',
  }),

  // Catálogo de protocolos (HSE)
  listProtocols: endpoint({
    method: 'GET',
    path: '/api/protocols',
    access: 'todos',
    query: S.ProtocolListQuery,
    response: S.ProtocolListResponse,
  }),
  getProtocol: endpoint({
    method: 'GET',
    path: '/api/protocols/:id',
    access: 'todos',
    params: S.IdParams,
    response: S.ProtocolResponse,
  }),
  createProtocol: endpoint({
    method: 'POST',
    path: '/api/protocols',
    access: HSE,
    body: S.ProtocolCreateRequest,
    response: S.ProtocolResponse,
  }),
  updateProtocol: endpoint({
    method: 'PATCH',
    path: '/api/protocols/:id',
    access: HSE,
    params: S.IdParams,
    body: S.ProtocolUpdateRequest,
    response: S.ProtocolResponse,
  }),
  deleteProtocol: endpoint({
    method: 'DELETE',
    path: '/api/protocols/:id',
    access: HSE,
    params: S.IdParams,
    response: S.DeletedResponse,
  }),

  // Catálogo de vocabulario (HSE)
  listVocab: endpoint({
    method: 'GET',
    path: '/api/vocab',
    access: HSE,
    query: S.VocabListQuery,
    response: S.VocabListResponse,
  }),
  getVocab: endpoint({
    method: 'GET',
    path: '/api/vocab/:id',
    access: HSE,
    params: S.IdParams,
    response: S.VocabResponse,
  }),
  createVocab: endpoint({
    method: 'POST',
    path: '/api/vocab',
    access: HSE,
    body: S.VocabCreateRequest,
    response: S.VocabResponse,
  }),
  updateVocab: endpoint({
    method: 'PATCH',
    path: '/api/vocab/:id',
    access: HSE,
    params: S.IdParams,
    body: S.VocabUpdateRequest,
    response: S.VocabResponse,
  }),
  deleteVocab: endpoint({
    method: 'DELETE',
    path: '/api/vocab/:id',
    access: HSE,
    params: S.IdParams,
    response: S.DeletedResponse,
  }),

  // Voz
  stt: endpoint({
    method: 'POST',
    path: '/api/stt',
    access: 'todos',
    requestContentType: 'multipart/form-data',
    response: S.SttResponse,
  }),

  // Telemetría
  telemetry: endpoint({
    method: 'POST',
    path: '/api/telemetry',
    access: 'todos',
    body: S.TelemetryRequest,
    response: S.TelemetryResponse,
  }),
  telemetrySummary: endpoint({
    method: 'GET',
    path: '/api/telemetry/summary',
    access: HSE_ADMIN,
    query: S.TelemetrySummaryQuery,
    response: S.TelemetrySummaryResponse,
  }),

  // Health
  health: endpoint({
    method: 'GET',
    path: '/api/health',
    access: 'publico',
    response: S.HealthResponse,
  }),
} as const satisfies Record<string, EndpointDef>;

export type ApiContract = typeof apiContract;
export type EndpointName = keyof ApiContract;

type Out<E, F extends string> = E extends { [P in F]: infer T }
  ? T extends z.ZodType
    ? z.infer<T>
    : undefined
  : undefined;
type In<E, F extends string> = E extends { [P in F]: infer T }
  ? T extends z.ZodType
    ? z.input<T>
    : undefined
  : undefined;

/** Body ya validado (salida del esquema); `undefined` si el endpoint no tiene body JSON. */
export type EndpointBody<K extends EndpointName> = Out<ApiContract[K], 'body'>;
/** Body tal como lo envía el cliente (entrada del esquema). */
export type EndpointBodyInput<K extends EndpointName> = In<ApiContract[K], 'body'>;
export type EndpointParams<K extends EndpointName> = Out<ApiContract[K], 'params'>;
export type EndpointQuery<K extends EndpointName> = Out<ApiContract[K], 'query'>;
/** Query tal como la envía el cliente (cadenas antes de transformar). */
export type EndpointQueryInput<K extends EndpointName> = In<ApiContract[K], 'query'>;
export type EndpointResponse<K extends EndpointName> = z.infer<ApiContract[K]['response']>;

/** Sustituye los parámetros `:nombre` de una ruta. Lanza un error si falta alguno. */
export function buildPath(path: string, params: Record<string, string> = {}): string {
  return path.replace(/:([A-Za-z_]\w*)/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Falta el parámetro de ruta "${name}"`);
    return encodeURIComponent(value);
  });
}
