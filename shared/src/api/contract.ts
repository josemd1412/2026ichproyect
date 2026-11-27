import type { z } from 'zod';
import type { Role } from '../domain/enums.js';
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
const OPERARIO = ['operario'] as const;
const SUPERVISOR = ['supervisor'] as const;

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
  emergency: endpoint({
    method: 'POST',
    path: '/api/reports/emergency',
    access: OPERARIO,
    body: S.EmergencyRequest,
    response: S.EmergencyResponse,
  }),
  listReports: endpoint({
    method: 'GET',
    path: '/api/reports',
    access: OPERARIO,
    query: S.MyReportsQuery,
    response: S.ReportListResponse,
  }),

  // Supervisor
  roomReports: endpoint({
    method: 'GET',
    path: '/api/rooms/:id/reports',
    access: SUPERVISOR,
    params: S.RoomIdParams,
    query: S.RoomReportsQuery,
    response: S.ReportListResponse,
  }),
  ackReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/ack',
    access: SUPERVISOR,
    params: S.IdParams,
    body: S.AckRequest,
    response: S.ReportResponse,
  }),
  assignReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/assign',
    access: SUPERVISOR,
    params: S.IdParams,
    body: S.AssignRequest,
    response: S.AssignResponse,
  }),
  closeReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/close',
    access: SUPERVISOR,
    params: S.IdParams,
    body: S.CloseRequest,
    response: S.ReportResponse,
  }),
  voidReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/void',
    access: SUPERVISOR,
    params: S.IdParams,
    body: S.VoidRequest,
    response: S.ReportResponse,
  }),
  recognizeReport: endpoint({
    method: 'POST',
    path: '/api/reports/:id/recognize',
    access: SUPERVISOR,
    params: S.IdParams,
    body: S.RecognizeRequest,
    response: S.RecognizeResponse,
  }),

  // Analytics (HSE)
  analytics: endpoint({
    method: 'GET',
    path: '/api/analytics',
    access: HSE,
    query: S.AnalyticsQuery,
    response: S.AnalyticsResponse,
  }),
  analyticsExportCsv: endpoint({
    method: 'GET',
    path: '/api/analytics/export.csv',
    access: HSE,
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
    access: HSE,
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
