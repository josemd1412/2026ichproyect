/**
 * Servicio de reportes (BE7; HU-02, HU-03, HU-06; CU-02, CU-03; RF-05, RF-08, RF-09; RNF-08).
 *
 * - `createDraft`: texto → contexto desde la base → `triage` (BE6) → reporte en BORRADOR + evento.
 *   Idempotente por `clientId` (cola offline de FE6, RF-20).
 * - `correctReport`: corrige campos de un borrador del autor y registra cada corrección.
 * - `confirmReport`: BORRADOR → ENVIADO con `transitionReport`.
 * - `transitionReport`: única puerta para cambiar el estado (`canTransition` + `ReportEvent`).
 *   BE8 la usa para ack, asignar, cerrar, anular y deshacer.
 *
 * Los reportes nunca se borran (RNF-08): no hay función de borrado.
 */
import {
  DEFAULT_SEVERITY,
  RISK_TYPES,
  UNDO_WINDOW_MS,
  canTransition,
  type ConfirmResponse,
  type DraftResponse,
  type Emotion,
  type MyReportsQuery,
  type Protocol,
  type ReportPatchRequest,
  type ReportPatchResponse,
  type ReportState,
  type RiskType,
  type TriageResult,
  type VocabularyTerm,
} from '@safemine/shared';
import { getPrisma, type PrismaClient } from '../../db/client';
import type {
  Prisma,
  Profile as DbProfile,
  Report as DbReport,
  User as DbUser,
  Zone as DbZone,
} from '../../db/generated/client';
import type { LlmProvider } from '../llm-gateway';
import {
  getActiveUserWithProfile,
  readConsents,
  resolveAssignedRoom,
  toApiProfile,
} from '../profile/service';
import {
  findProtocol,
  formatCitation,
  GENERIC_INSTRUCTION,
  genericProtocol,
  getProtocolById,
  isGenericProtocol,
} from '../protocols';
import { buildMessageParts, joinMessage, triage, type TriageContext } from '../triage';
import { emitReportEvent, type ReportFieldChange } from './events';
import {
  correctedConfirmationMode,
  missingFields,
  shortZone,
  storedConfirmationMode,
  SUPERVISION_ROLES,
  toApiReport,
  toApiReportEvent,
  type ReportEventNote,
  type ReportViewer,
} from './mappers';

/** Error de negocio con código HTTP y mensaje amable (las rutas lo envían como `ApiError`). */
export class ReportServiceError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    readonly userMessage: string,
    readonly details?: unknown,
  ) {
    super(userMessage);
    this.name = 'ReportServiceError';
  }
}

const notFound = () =>
  new ReportServiceError(404, 'reporte_no_encontrado', 'No encontramos ese reporte.');

/** Etiquetas legibles de los estados, para los mensajes. */
export const STATE_LABELS: Readonly<Record<ReportState, string>> = {
  BORRADOR: 'en borrador',
  ENVIADO: 'enviado',
  RECIBIDO: 'recibido',
  EN_ATENCION: 'en atención',
  CERRADO: 'cerrado',
  ANULADO: 'anulado',
};

/** Las emociones declaradas valen durante un turno (12 h) para adaptar el tono (RF-17). */
const DECLARED_EMOTION_TTL_MS = 12 * 60 * 60 * 1000;

const RISK_TYPE_SET = new Set<string>(RISK_TYPES);

function isRiskTypeTerm(value: string): value is Exclude<RiskType, 'otro'> {
  return value !== 'otro' && RISK_TYPE_SET.has(value);
}

function json(note: ReportEventNote): string {
  return JSON.stringify(note);
}

// ── Contexto del triage ─────────────────────────────────────────────────────

export interface DraftContext {
  user: DbUser;
  profile: DbProfile;
  /** Zonas válidas del área del usuario (o todas si no tiene área). */
  zonas: DbZone[];
  /** Zona donde está el operario (la indicada o la de su sala). */
  zonaActual: DbZone | null;
  /** Turno de la sala asignada, para ubicar la sala de la zona reportada. */
  turnoId: string | null;
  /** Sala asignada del usuario (respaldo si la zona no se conoce). */
  roomId: string | null;
  triage: TriageContext;
}

function toVocabulary(rows: { termino: string; normalizado: string }[]): VocabularyTerm[] {
  return rows.flatMap((row) =>
    isRiskTypeTerm(row.normalizado) ? [{ termino: row.termino, tipo: row.normalizado }] : [],
  );
}

function declaredEmotion(profile: DbProfile, now: Date): Emotion | null {
  const api = toApiProfile(profile);
  if (!api.consentimientos.emociones || !api.adaptarEmocion) return null;
  const declaradas = api.emociones
    .filter((e) => e.origen === 'declarada')
    .filter((e) => now.getTime() - new Date(e.en).getTime() <= DECLARED_EMOTION_TTL_MS)
    .sort((a, b) => b.en.localeCompare(a.en));
  return declaradas[0]?.emocion ?? null;
}

/**
 * Arma el contexto del triage desde la base: zona actual (la indicada o la de la sala del usuario),
 * zonas válidas del área, vocabulario del área y personal (si lo consintió) y emoción declarada
 * (si consintió emociones y no desactivó la adaptación).
 */
export async function buildDraftContext(
  prisma: PrismaClient,
  userId: string,
  zonaActualId: string | null | undefined,
  now: Date,
): Promise<DraftContext> {
  const found = await getActiveUserWithProfile(prisma, userId);
  if (!found) {
    throw new ReportServiceError(
      401,
      'usuario_inactivo',
      'Tu sesión ya no es válida. Vuelve a ingresar con tu fotocheck.',
    );
  }
  const { user, profile } = found;
  const sala = await resolveAssignedRoom(prisma, user, profile);
  const zonas = await prisma.zone.findMany({
    where: user.areaId ? { areaId: user.areaId } : {},
    orderBy: { nombre: 'asc' },
  });
  const zonaActual =
    zonas.find((z) => z.id === zonaActualId) ?? zonas.find((z) => z.id === sala?.zonaId) ?? null;

  const consents = readConsents(profile.consentimientos);
  const [vocabArea, vocabUsuario] = await Promise.all([
    user.areaId ? prisma.vocabTerm.findMany({ where: { areaId: user.areaId } }) : [],
    consents.vocabulario ? prisma.vocabTerm.findMany({ where: { profileId: user.id } }) : [],
  ]);

  return {
    user,
    profile,
    zonas,
    zonaActual,
    turnoId: sala?.turnoId ?? null,
    roomId: sala?.id ?? user.roomId,
    triage: {
      zonaActual: zonaActual?.nombre ?? null,
      zonasValidas: zonas.map((z) => z.nombre),
      vocabularioArea: toVocabulary(vocabArea),
      vocabularioUsuario: toVocabulary(vocabUsuario),
      emocionDeclarada: declaredEmotion(profile, now),
    },
  };
}

// ── Mensajes ────────────────────────────────────────────────────────────────

async function protocolFor(
  prisma: PrismaClient,
  row: Pick<DbReport, 'protocoloId' | 'tipo'>,
): Promise<Protocol> {
  const stored = row.protocoloId ? await getProtocolById(row.protocoloId, prisma) : null;
  const tipo = RISK_TYPE_SET.has(row.tipo ?? '') ? (row.tipo as RiskType) : 'otro';
  return stored ?? genericProtocol(tipo);
}

function protocolText(protocol: Protocol): string {
  return isGenericProtocol(protocol) ? GENERIC_INSTRUCTION : formatCitation(protocol);
}

/** Reconstruye el `TriageResult` desde un reporte guardado (reintentos idempotentes, PATCH). */
function triageFromRow(row: DbReport, zonaNombre: string | null): TriageResult {
  const report = toApiReport(row, { id: row.autorId, role: 'operario' });
  const emocion = ['calma', 'apuro', 'estres', 'miedo'].includes(row.emocionInferida ?? '')
    ? (row.emocionInferida as Emotion)
    : null;
  return {
    tipo: report.tipo,
    zona: shortZone(zonaNombre),
    ubicacion: report.ubicacion,
    descripcion: report.descripcion,
    personasAfectadas: report.personasAfectadas,
    severidad: report.severidadIA,
    esEmergencia: report.emergencia,
    confianza: report.confianza,
    emocionInferida: emocion,
    faltantes: missingFields(row),
  };
}

async function zoneName(prisma: PrismaClient, zonaId: string | null): Promise<string | null> {
  if (!zonaId) return null;
  return (await prisma.zone.findUnique({ where: { id: zonaId } }))?.nombre ?? null;
}

// ── Borrador ────────────────────────────────────────────────────────────────

export interface CreateDraftInput {
  texto: string;
  clientId?: string | null;
  zonaActual?: string | null;
  anonimo?: boolean;
}

export interface CreateDraftOptions {
  prisma?: PrismaClient;
  llm: LlmProvider;
  now?: () => Date;
}

export interface CreateDraftResult {
  response: DraftResponse;
  /** `true` si el `clientId` ya existía y se devolvió el mismo reporte sin llamar al triage. */
  repetido: boolean;
}

/** Respuesta de un reporte ya existente con ese `clientId` (sin volver a llamar al LLM). */
async function replayDraft(
  prisma: PrismaClient,
  row: DbReport,
  viewer: ReportViewer,
): Promise<DraftResponse> {
  const zonaNombre = await zoneName(prisma, row.zonaId);
  const resultado = triageFromRow(row, zonaNombre);
  const protocolo = await protocolFor(prisma, row);
  const modo = storedConfirmationMode(row);
  const mensaje = joinMessage(
    buildMessageParts({
      resultado,
      modo,
      protocolo: protocolText(protocolo),
      emocion: resultado.emocionInferida,
      zonaActual: null,
    }),
  );
  return {
    report: toApiReport(row, viewer),
    triage: resultado,
    protocolo,
    mensaje,
    confirmacion: modo,
    provisional: row.provisional,
  };
}

async function existingByClientId(
  prisma: PrismaClient,
  clientId: string,
  viewer: ReportViewer,
): Promise<DraftResponse | null> {
  const row = await prisma.report.findUnique({ where: { clientId } });
  if (!row) return null;
  if (row.autorId !== viewer.id) {
    throw new ReportServiceError(
      409,
      'client_id_en_uso',
      'Ese identificador de reporte ya está en uso. Vuelve a enviar el reporte.',
    );
  }
  return replayDraft(prisma, row, viewer);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Crea un borrador con el triage (POST /reports/draft). Si ya existe un reporte con ese `clientId`
 * del mismo autor, lo devuelve tal cual (idempotencia de la cola offline).
 */
export async function createDraft(
  viewer: ReportViewer,
  input: CreateDraftInput,
  options: CreateDraftOptions,
): Promise<CreateDraftResult> {
  const prisma = options.prisma ?? getPrisma();
  const now = options.now ?? (() => new Date());
  const clientId = input.clientId ?? null;

  if (clientId) {
    const previo = await existingByClientId(prisma, clientId, viewer);
    if (previo) return { response: previo, repetido: true };
  }

  const ctx = await buildDraftContext(prisma, viewer.id, input.zonaActual, now());
  // Se guarda el protocolo completo que eligió el triage para devolverlo en la respuesta.
  const elegido: { protocolo?: Protocol } = {};
  const outcome = await triage(input.texto, ctx.triage, {
    llm: options.llm,
    findProtocol: async (tipo, texto) => {
      elegido.protocolo = await findProtocol(tipo, texto, prisma);
      return elegido.protocolo;
    },
  });
  const { resultado } = outcome;

  // La zona del triage ("3") se enlaza con la zona de la base; nunca se asume la zona actual.
  const zona = resultado.zona
    ? (ctx.zonas.find((z) => shortZone(z.nombre) === resultado.zona) ?? null)
    : null;
  // La alerta va a la sala de la zona reportada en el turno del operario; si no, a su sala.
  const salaZona =
    zona && ctx.turnoId
      ? await prisma.room.findUnique({
          where: { zonaId_turnoId: { zonaId: zona.id, turnoId: ctx.turnoId } },
        })
      : null;

  const data: Prisma.ReportUncheckedCreateInput = {
    clientId,
    autorId: viewer.id,
    zonaId: zona?.id ?? null,
    roomId: salaZona?.id ?? ctx.roomId,
    tipo: resultado.tipo,
    ubicacion: resultado.ubicacion,
    descripcion: resultado.descripcion,
    transcripcion: input.texto,
    personasAfectadas: resultado.personasAfectadas,
    severidadIA: resultado.severidad,
    severidadFinal: null,
    confianza: resultado.confianza,
    fuenteTriage: outcome.fuente,
    emocionInferida: resultado.emocionInferida,
    provisional: outcome.provisional,
    emergencia: resultado.esEmergencia,
    anonimo: input.anonimo ?? ctx.profile.anonimoPorDefecto,
    estado: 'BORRADOR',
    protocoloId: outcome.protocoloId,
    eventos: {
      create: {
        actorId: viewer.id,
        deEstado: null,
        aEstado: 'BORRADOR',
        nota: json({ accion: 'creado', fuente: outcome.fuente, provisional: outcome.provisional }),
      },
    },
  };

  let row: DbReport;
  try {
    row = await prisma.report.create({ data });
  } catch (error) {
    // Dos reintentos simultáneos con el mismo `clientId`: gana el primero y se devuelve ese.
    if (clientId && isUniqueViolation(error)) {
      const previo = await existingByClientId(prisma, clientId, viewer);
      if (previo) return { response: previo, repetido: true };
    }
    throw error;
  }

  void emitReportEvent({
    type: 'creado',
    reportId: row.id,
    actorId: viewer.id,
    report: toApiReport(row),
    row,
    en: now().toISOString(),
    transcripcion: input.texto,
    clientId,
    triage: {
      resultado,
      fuente: outcome.fuente,
      provisional: outcome.provisional,
      modoConfirmacion: outcome.modoConfirmacion,
      protocoloId: outcome.protocoloId,
      protocoloCodigo: outcome.protocolo.codigo,
    },
    telemetria: outcome.telemetria,
  });

  return {
    response: {
      report: toApiReport(row, viewer),
      triage: resultado,
      protocolo: elegido.protocolo ?? genericProtocol(resultado.tipo),
      mensaje: outcome.mensaje,
      confirmacion: outcome.modoConfirmacion,
      provisional: outcome.provisional,
    },
    repetido: false,
  };
}

// ── Lectura y autorización ──────────────────────────────────────────────────

async function loadOwnDraft(
  prisma: PrismaClient,
  viewer: ReportViewer,
  id: string,
  accion: string,
): Promise<DbReport> {
  const row = await prisma.report.findUnique({ where: { id } });
  if (!row) throw notFound();
  if (row.autorId !== viewer.id) {
    throw new ReportServiceError(403, 'no_es_autor', `Solo quien creó el reporte puede ${accion}.`);
  }
  return row;
}

/** `GET /reports/:id`: el autor o los roles de supervisión (supervisor, HSE). */
export async function getReportForViewer(
  viewer: ReportViewer,
  id: string,
  prisma: PrismaClient = getPrisma(),
) {
  const row = await prisma.report.findUnique({ where: { id } });
  if (!row) throw notFound();
  if (row.autorId !== viewer.id && !SUPERVISION_ROLES.includes(viewer.role)) {
    throw new ReportServiceError(403, 'sin_permiso', 'No tienes permiso para ver este reporte.');
  }
  return toApiReport(row, viewer);
}

/** `GET /reports?mine=1`: reportes del usuario, del más reciente al más antiguo. */
export async function listMyReports(
  viewer: ReportViewer,
  query: MyReportsQuery,
  prisma: PrismaClient = getPrisma(),
) {
  const rows = await prisma.report.findMany({
    where: { autorId: viewer.id, ...(query.estado ? { estado: query.estado } : {}) },
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
  });
  return rows.map((row) => toApiReport(row, viewer));
}

// ── Corrección ──────────────────────────────────────────────────────────────

const FIELD_LABELS: Readonly<Record<ReportFieldChange['campo'], string>> = {
  tipo: 'el tipo',
  zonaId: 'la zona',
  ubicacion: 'la ubicación',
  descripcion: 'la descripción',
  personasAfectadas: 'las personas afectadas',
  anonimo: 'el anonimato',
};

function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} y ${labels.at(-1)}`;
}

/** `PATCH /reports/:id`: corrige campos de un borrador propio (RF-09, CU-03). */
export async function correctReport(
  viewer: ReportViewer,
  id: string,
  patch: ReportPatchRequest,
  options: { prisma?: PrismaClient; now?: () => Date } = {},
): Promise<ReportPatchResponse> {
  const prisma = options.prisma ?? getPrisma();
  const now = options.now ?? (() => new Date());
  const row = await loadOwnDraft(prisma, viewer, id, 'corregirlo');
  if (row.estado !== 'BORRADOR') {
    throw new ReportServiceError(
      409,
      'no_es_borrador',
      `Este reporte ya está ${STATE_LABELS[row.estado]}; solo se puede corregir un borrador.`,
      { estado: row.estado },
    );
  }

  let nuevaZona: DbZone | null = null;
  if (patch.zonaId !== undefined) {
    nuevaZona = await prisma.zone.findUnique({ where: { id: patch.zonaId } });
    if (!nuevaZona) {
      throw new ReportServiceError(
        400,
        'zona_desconocida',
        'No encontramos esa zona. Elige una de la lista o dila de nuevo.',
      );
    }
  }

  const cambios: ReportFieldChange[] = [];
  const data: Prisma.ReportUncheckedUpdateInput = {};
  const fields = [
    'tipo',
    'zonaId',
    'ubicacion',
    'descripcion',
    'personasAfectadas',
    'anonimo',
  ] as const;
  for (const campo of fields) {
    const nuevo = patch[campo];
    if (nuevo === undefined || nuevo === row[campo]) continue;
    const cambio: ReportFieldChange = { campo, anterior: row[campo], nuevo };
    if (campo === 'zonaId') {
      cambio.anteriorTexto = await zoneName(prisma, row.zonaId);
      cambio.nuevoTexto = nuevaZona?.nombre ?? null;
    }
    cambios.push(cambio);
    (data as Record<string, unknown>)[campo] = nuevo;
  }

  // Un tipo nuevo trae su propio protocolo del catálogo (nunca generado, RF-07).
  if (patch.tipo !== undefined && patch.tipo !== row.tipo) {
    const protocolo = await findProtocol(patch.tipo, row.transcripcion, prisma);
    data.protocoloId = isGenericProtocol(protocolo) ? null : protocolo.id;
    // Incendio, gas o persona herida son peligro: la corrección nunca los deja por debajo.
    if (DEFAULT_SEVERITY[patch.tipo] === 'rojo') data.severidadIA = 'rojo';
  }
  // La sala sigue a la zona corregida (mismo turno), para que la alerta llegue a quien corresponde.
  if (nuevaZona && row.roomId) {
    const salaActual = await prisma.room.findUnique({ where: { id: row.roomId } });
    const salaZona = salaActual
      ? await prisma.room.findUnique({
          where: { zonaId_turnoId: { zonaId: nuevaZona.id, turnoId: salaActual.turnoId } },
        })
      : null;
    if (salaZona) data.roomId = salaZona.id;
  }

  let updated = row;
  if (cambios.length > 0) {
    updated = await prisma.$transaction(async (tx) => {
      const res = await tx.report.updateMany({ where: { id, estado: 'BORRADOR' }, data });
      if (res.count !== 1) {
        throw new ReportServiceError(
          409,
          'no_es_borrador',
          'Este reporte cambió de estado mientras lo corregías; ya no se puede corregir.',
        );
      }
      for (const c of cambios) {
        await tx.reportEvent.create({
          data: {
            reportId: id,
            actorId: viewer.id,
            deEstado: 'BORRADOR',
            aEstado: 'BORRADOR',
            nota: json({ accion: 'correccion', ...c }),
          },
        });
      }
      return tx.report.findUniqueOrThrow({ where: { id } });
    });
  }

  const modo =
    cambios.length > 0 ? correctedConfirmationMode(updated) : storedConfirmationMode(updated);
  const zonaNombre = nuevaZona?.nombre ?? (await zoneName(prisma, updated.zonaId));
  const resultado = triageFromRow(updated, zonaNombre);
  const protocolo = await protocolFor(prisma, updated);
  const cuerpo = joinMessage(
    buildMessageParts({
      resultado,
      modo,
      protocolo: protocolText(protocolo),
      emocion: null,
      zonaActual: null,
    }),
  );
  const mensaje =
    cambios.length > 0
      ? `Listo, corregí ${joinLabels(cambios.map((c) => FIELD_LABELS[c.campo]))}. ${cuerpo}`
      : `No había nada que cambiar. ${cuerpo}`;

  if (cambios.length > 0) {
    void emitReportEvent({
      type: 'corregido',
      reportId: id,
      actorId: viewer.id,
      report: toApiReport(updated),
      row: updated,
      en: now().toISOString(),
      transcripcion: updated.transcripcion,
      cambios,
      modoConfirmacion: modo,
    });
  }

  return { report: toApiReport(updated, viewer), mensaje, confirmacion: modo };
}

// ── Transiciones de estado ──────────────────────────────────────────────────

export interface TransitionOptions {
  prisma?: PrismaClient;
  /** Campos extra que se actualizan junto con el estado (p. ej. `severidadFinal`). */
  data?: Omit<Prisma.ReportUncheckedUpdateManyInput, 'estado'>;
  now?: () => Date;
}

export interface TransitionResult {
  /** Fila actualizada (usar `toApiReport(row, viewer)` para responder). */
  row: DbReport;
  deEstado: ReportState;
  aEstado: ReportState;
  event: ReturnType<typeof toApiReportEvent>;
}

/**
 * Cambia el estado de un reporte validando con `canTransition` y registra un `ReportEvent`
 * (RNF-08). Fija `enviadoEn` al pasar a ENVIADO y `cerradoEn` al pasar a CERRADO.
 * Publica el evento `transicion` en el bus. Lanza `ReportServiceError` 404 o 409.
 *
 * No comprueba permisos: eso le toca a la ruta que la llama.
 */
export async function transitionReport(
  id: string,
  to: ReportState,
  actorId: string | null,
  nota?: string | null,
  options: TransitionOptions = {},
): Promise<TransitionResult> {
  const prisma = options.prisma ?? getPrisma();
  const now = (options.now ?? (() => new Date()))();
  const current = await prisma.report.findUnique({ where: { id } });
  if (!current) throw notFound();
  const from = current.estado;
  const invalid = () =>
    new ReportServiceError(
      409,
      'transicion_invalida',
      `El reporte está ${STATE_LABELS[from]} y no puede pasar a ${STATE_LABELS[to]}.`,
      { deEstado: from, aEstado: to },
    );
  if (!canTransition(from, to)) throw invalid();

  const data: Prisma.ReportUncheckedUpdateManyInput = {
    ...options.data,
    estado: to,
    ...(to === 'ENVIADO' ? { enviadoEn: now } : {}),
    ...(to === 'CERRADO' ? { cerradoEn: now } : {}),
  };

  const { row, event } = await prisma.$transaction(async (tx) => {
    // `where` con el estado leído: si otra petición lo cambió antes, no se pisa (409).
    const res = await tx.report.updateMany({ where: { id, estado: from }, data });
    if (res.count !== 1) throw invalid();
    const event = await tx.reportEvent.create({
      data: { reportId: id, actorId, deEstado: from, aEstado: to, nota: nota ?? null },
    });
    const row = await tx.report.findUniqueOrThrow({ where: { id } });
    return { row, event };
  });

  void emitReportEvent({
    type: 'transicion',
    reportId: id,
    actorId,
    report: toApiReport(row),
    row,
    en: now.toISOString(),
    deEstado: from,
    aEstado: to,
    nota: nota ?? null,
  });

  return { row, deEstado: from, aEstado: to, event: toApiReportEvent(event) };
}

// ── Confirmación ────────────────────────────────────────────────────────────

/**
 * `POST /reports/:id/confirm`: BORRADOR → ENVIADO (RF-08). Si ya estaba ENVIADO por una
 * confirmación anterior (reintento de la cola offline), responde lo mismo sin otro evento.
 * El reconocimiento (racha, insignias) lo completa BE10; aquí va un agradecimiento neutro.
 */
export async function confirmReport(
  viewer: ReportViewer,
  id: string,
  options: { prisma?: PrismaClient; now?: () => Date } = {},
): Promise<ConfirmResponse> {
  const prisma = options.prisma ?? getPrisma();
  const now = options.now ?? (() => new Date());
  const row = await loadOwnDraft(prisma, viewer, id, 'enviarlo');

  let updated: DbReport;
  let enviadoEn: Date;
  let nuevo = false;
  if (row.estado === 'ENVIADO' && row.enviadoEn) {
    updated = row;
    enviadoEn = row.enviadoEn;
  } else {
    const result = await transitionReport(id, 'ENVIADO', viewer.id, null, { prisma, now });
    updated = result.row;
    enviadoEn = result.row.enviadoEn ?? now();
    nuevo = true;
  }
  const deshacerHasta = new Date(enviadoEn.getTime() + UNDO_WINDOW_MS).toISOString();

  const autor = await prisma.user.findUnique({
    where: { id: viewer.id },
    include: { perfil: true },
  });
  const nombre = autor?.nombre.split(/\s+/)[0] ?? '';

  if (nuevo) {
    void emitReportEvent({
      type: 'confirmado',
      reportId: id,
      actorId: viewer.id,
      report: toApiReport(updated),
      row: updated,
      en: now().toISOString(),
      deshacerHasta,
    });
  }

  return {
    report: toApiReport(updated, viewer),
    reconocimiento: {
      mensaje: nombre
        ? `Gracias, ${nombre}. Tu reporte fue enviado al supervisor.`
        : 'Gracias. Tu reporte fue enviado al supervisor.',
      racha: autor?.perfil?.racha ?? 0,
      insigniasNuevas: [],
    },
    deshacerHasta,
  };
}
