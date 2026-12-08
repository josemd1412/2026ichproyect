/**
 * Alertas, gestión del supervisor y emergencia (BE8; HU-07, HU-08, HU-15, HU-16; CU-04, CU-07;
 * RF-10, RF-11, RF-12, RF-19, RF-25; RNF-05, RNF-08, RNF-11).
 *
 * - Al confirmarse un reporte se emite `report:new` a su sala; si es rojo, también a la brigada y
 *   se arma el escalamiento de 30 s.
 * - ack → RECIBIDO, assign → EN_ATENCION + acción correctiva, close → CERRADO, void → ANULADO.
 * - Cambio de severidad al instante (EVF.6): fija `severidadFinal` sin cambiar el estado y conserva
 *   `severidadIA`; deja un `ReportEvent` con nota JSON `cambio_severidad`.
 *   Cada cambio deja un `ReportEvent` (vía `transitionReport`) y emite `report:updated` a la sala y
 *   al autor (acuse).
 * - El autor puede deshacer en 10 s (no rojos), marcar una alerta roja como falsa alarma o
 *   cancelar su borrador.
 * - Emergencia: reporte rojo directo en ENVIADO, sin LLM, con `alert:emergency` a sala y brigada.
 *
 * Los reportes nunca se borran (RNF-08): anular siempre deja el reporte en el historial.
 */
import {
  UNDO_WINDOW_MS,
  classifyByRules,
  type AckRequest,
  type AssignResponse,
  type AssignWithSeverityRequest,
  type CloseRequest,
  type EmergencyDetailsRequest,
  type EmergencyRequest,
  type EmergencyResponse,
  type HelpRequest,
  type HelpResponse,
  type Protocol,
  type ReportState,
  type RoomReportsQuery,
  type Severity,
  type SeverityChangeRequest,
  type VoidReason,
  type VoidRequest,
} from '@safemine/shared';
import type { PrismaClient } from '../../db/client';
import type { Prisma, Report as DbReport } from '../../db/generated/client';
import { getActiveUserWithProfile, resolveAssignedRoom } from '../profile/service';
import {
  findProtocol,
  getProtocolById,
  isGenericProtocol,
  MAX_IMMEDIATE_STEPS,
} from '../protocols';
import { emitToBrigade, emitToRoom, emitToUser, roomChannel } from '../realtime';
import {
  emitReportEvent,
  onReportEvent,
  ReportServiceError,
  STATE_LABELS,
  toApiReport,
  transitionReport,
  type ReportViewer,
  type TransitionResult,
} from '../reports';
import {
  compareForBrigade,
  compareForSupervisor,
  effectiveSeverity,
  isRedAlert,
  joinNotes,
  sentAt,
  SEVERITY_LABELS,
  severityChangeNote,
  toApiCorrectiveAction,
} from '../reports/supervisor';
import { EscalationScheduler, type AlertClock } from './escalation';
import './events';

// ── Textos ──────────────────────────────────────────────────────────────────

/** Nota del `ReportEvent` al deshacer dentro de los 10 s (RF-25). */
export const UNDO_NOTE = 'deshecho por el autor';
/** Nota del `ReportEvent` al cancelar un borrador (CU-02, paso 9b). */
export const CANCEL_NOTE = 'cancelado por el operario';
/** Nota que ve el supervisor cuando el autor marca su alerta roja como falsa alarma (HU-08, c. 3). */
export const FALSE_ALARM_NOTE =
  'El autor indica que fue una falsa alarma. Revísalo y anúlalo si corresponde.';
/** Nota del `ReportEvent` de una emergencia enviada sin confirmación (CU-04). */
export const EMERGENCY_NOTE = 'Emergencia enviada sin confirmación.';
/** Descripción provisional de una emergencia sin texto. */
export const EMERGENCY_PLACEHOLDER = 'Emergencia reportada con el botón; aún sin descripción.';

/** Añade la acción pedida a la brigada, si la hay. */
const forBrigade = <T extends object>(report: T, accion: string | undefined) =>
  accion ? { ...report, accionBrigada: accion } : report;

/** Instrucciones de autoprotección si el catálogo no tiene un protocolo para el riesgo (RF-10). */
export const SELF_PROTECTION_STEPS: readonly string[] = [
  'Aléjate del peligro si puedes hacerlo sin riesgo.',
  'Avisa a las personas que están cerca.',
  'Espera a la brigada en un lugar seguro.',
];

const VOID_LABELS: Readonly<Record<VoidReason, string>> = {
  deshacer: 'deshecho por el autor',
  falsa_alarma: 'falsa alarma',
  duplicado: 'duplicado',
};

/** Estados que el dashboard muestra si no se filtra por estado (HU-08 c. 1: el anulado desaparece). */
const DASHBOARD_HIDDEN_STATES: readonly ReportState[] = ['BORRADOR', 'ANULADO'];

/** Estados en los que la severidad ya no se cambia (EVF.6): borrador del operario o finales. */
const SEVERITY_LOCKED_STATES: readonly ReportState[] = ['BORRADOR', 'CERRADO', 'ANULADO'];

const notFound = () =>
  new ReportServiceError(404, 'reporte_no_encontrado', 'No encontramos ese reporte.');

const notAuthor = (accion: string) =>
  new ReportServiceError(403, 'no_es_autor', `Solo quien creó el reporte puede ${accion}.`);

// ── Servicio ────────────────────────────────────────────────────────────────

export interface AlertsLogger {
  warn: (obj: object, msg?: string) => void;
  error: (obj: object, msg?: string) => void;
}

export interface AlertsServiceOptions {
  prisma: PrismaClient;
  now?: () => Date;
  log?: AlertsLogger;
  /** Reloj del escalamiento (tests). */
  clock?: AlertClock;
  /** Espera antes de escalar (por defecto 30 s). */
  escalationMs?: number;
  /** Veces que se reemite una alerta sin acuse (por defecto 3). */
  escalationMaxAttempts?: number;
  /**
   * Ids de los supervisores conectados que **no** están en el canal indicado (para escalar).
   * Lo implementa la ruta con `app.io.fetchSockets()`.
   */
  connectedSupervisors?: (exceptChannel: string | null) => Promise<string[]>;
}

export class AlertsService {
  readonly escalation: EscalationScheduler;
  private readonly prisma: PrismaClient;
  private readonly now: () => Date;
  private readonly log?: AlertsLogger;
  private readonly connectedSupervisors: (exceptChannel: string | null) => Promise<string[]>;
  private readonly unsubscribe: (() => void)[] = [];

  constructor(options: AlertsServiceOptions) {
    this.prisma = options.prisma;
    this.now = options.now ?? (() => new Date());
    this.log = options.log;
    this.connectedSupervisors = options.connectedSupervisors ?? (async () => []);
    this.escalation = new EscalationScheduler({
      clock: options.clock,
      delayMs: options.escalationMs,
      maxAttempts: options.escalationMaxAttempts,
      onExpire: (id, intento) => this.escalate(id, intento),
      onError: (err, reportId) =>
        this.log?.error({ err, reportId }, 'No se pudo escalar la alerta sin acuse'),
    });
  }

  /** Se suscribe al bus de reportes: emisión al confirmar y cancelación del escalamiento. */
  attach(): void {
    this.unsubscribe.push(
      onReportEvent('confirmado', (e) => this.onConfirmed(e.row)),
      onReportEvent('transicion', (e) => {
        if (e.deEstado === 'ENVIADO' && e.aEstado !== 'ENVIADO') this.escalation.cancel(e.reportId);
      }),
    );
  }

  /** Se desuscribe y cancela los escalamientos pendientes (al cerrar la app). */
  detach(): void {
    for (const off of this.unsubscribe.splice(0)) off();
    this.escalation.stop();
  }

  // ── Emisión al confirmar (HU-15 c. 1, RNF-05: ≤ 2 s) ─────────────────────

  async onConfirmed(row: DbReport): Promise<void> {
    const payload = { report: toApiReport(row) };
    if (row.roomId) {
      await this.safely(() => emitToRoom(row.roomId!, 'report:new', payload), row.id);
    } else {
      this.log?.warn(
        { reportId: row.id },
        'Reporte confirmado sin sala: solo se avisa a la brigada',
      );
    }
    if (isRedAlert(row)) {
      await this.safely(() => emitToBrigade('report:new', payload), row.id);
      this.escalation.schedule(row.id);
    }
  }

  // ── Gestión del supervisor (HU-16, CU-07) ─────────────────────────────────

  /** `POST /reports/:id/ack`: ENVIADO → RECIBIDO, con severidad final opcional. */
  async ack(viewer: ReportViewer, id: string, body: AckRequest | null | undefined) {
    const row = await this.loadForSupervision(id);
    if (row.estado === 'RECIBIDO' || row.estado === 'EN_ATENCION') {
      throw new ReportServiceError(409, 'ya_recibido', 'Este reporte ya fue recibido.', {
        estado: row.estado,
      });
    }
    const severidad = body?.severidadFinal;
    const result = await this.transition(
      row,
      'RECIBIDO',
      viewer.id,
      joinNotes(severityChangeNote(row, severidad), body?.nota),
      severidad,
      // El "Recibido" de la propia brigada no reordena su lista: no es algo que le envíen.
      viewer.role === 'brigada',
    );
    return { report: toApiReport(result.row, viewer) };
  }

  /**
   * `POST /reports/:id/assign`: → EN_ATENCION y crea la acción correctiva. Si el reporte seguía en
   * ENVIADO, primero se registra el acuse (RECIBIDO), para no saltarse la máquina de estados.
   */
  async assign(
    viewer: ReportViewer,
    id: string,
    body: AssignWithSeverityRequest,
  ): Promise<AssignResponse> {
    let row = await this.loadForSupervision(id);
    if (row.estado === 'ENVIADO') {
      row = (await this.transition(row, 'RECIBIDO', viewer.id, 'Recibido al asignar la acción.'))
        .row;
    }
    const nota = joinNotes(
      severityChangeNote(row, body.severidadFinal),
      `Asignado a ${body.responsable}: ${body.accion}.`,
      body.nota,
    );
    const result = await this.transition(row, 'EN_ATENCION', viewer.id, nota, body.severidadFinal);
    const accion = await this.prisma.correctiveAction.create({
      data: {
        reportId: id,
        responsable: body.responsable,
        accion: body.accion,
        asignadaPorId: viewer.id,
      },
    });
    // Aviso a la brigada, sea cual sea la severidad: se lo acaban de enviar.
    if (/brigada/i.test(body.responsable)) {
      const payload = { report: forBrigade(toApiReport(result.row), body.accion) };
      await this.safely(() => emitToBrigade('report:new', payload), id);
    }
    return { report: toApiReport(result.row, viewer), accion: toApiCorrectiveAction(accion) };
  }

  /** `POST /reports/:id/close`: EN_ATENCION → CERRADO con nota; completa las acciones abiertas. */
  async close(viewer: ReportViewer, id: string, body: CloseRequest | null | undefined) {
    const row = await this.loadForSupervision(id);
    const severidad = body?.severidadFinal;
    const result = await this.transition(
      row,
      'CERRADO',
      viewer.id,
      joinNotes(severityChangeNote(row, severidad), body?.nota),
      severidad,
    );
    await this.prisma.correctiveAction.updateMany({
      where: { reportId: id, estado: { not: 'HECHA' } },
      data: { estado: 'HECHA' },
    });
    return { report: toApiReport(result.row, viewer) };
  }

  /** `POST /reports/:id/void`: → ANULADO con motivo obligatorio (falsa alarma o duplicado). */
  async voidReport(viewer: ReportViewer, id: string, body: VoidRequest) {
    if (body.motivo === 'deshacer') {
      throw new ReportServiceError(
        400,
        'motivo_no_valido',
        'Para anular un reporte elige "falsa alarma" o "duplicado"; deshacer es solo para quien lo envió.',
      );
    }
    const row = await this.loadForSupervision(id);
    const result = await this.transition(
      row,
      'ANULADO',
      viewer.id,
      joinNotes(`Anulado: ${VOID_LABELS[body.motivo]}.`, body.nota),
    );
    await this.emitVoided(result.row, body.motivo);
    return { report: toApiReport(result.row, viewer) };
  }

  /**
   * `PATCH /reports/:id/severity` (EVF.6; HU-16 c. 2, RNF-11): guarda la severidad final al
   * instante, sin cambiar el estado y sin tocar la de la IA. Deja un `ReportEvent` con la nota JSON
   * `{accion:'cambio_severidad', anterior, nuevo}` y avisa a la sala, al autor y, si el reporte es
   * o era rojo, a la brigada. En ENVIADO, pasar a rojo arma el escalamiento y bajar de rojo lo
   * cancela.
   */
  async changeSeverity(viewer: ReportViewer, id: string, body: SeverityChangeRequest) {
    const row = await this.prisma.report.findUnique({ where: { id } });
    if (!row) throw notFound();
    if (SEVERITY_LOCKED_STATES.includes(row.estado)) {
      throw new ReportServiceError(
        409,
        'severidad_no_editable',
        `Este reporte está ${STATE_LABELS[row.estado]}; su severidad ya no cambia.`,
        { estado: row.estado },
      );
    }
    const nuevo = body.severidadFinal;
    // Reintento (doble toque o cola sin red): misma severidad final, sin otro evento.
    if (row.severidadFinal === nuevo) return { report: toApiReport(row, viewer) };

    const anterior = effectiveSeverity(row);
    const eraRoja = isRedAlert(row);
    const nota = JSON.stringify({ accion: 'cambio_severidad', anterior, nuevo });
    const conflict = () =>
      new ReportServiceError(
        409,
        'reporte_cambiado',
        'El reporte cambió hace un momento. Vuelve a intentarlo.',
      );
    const updated = await this.prisma.$transaction(async (tx) => {
      // `where` con el estado leído: si otra petición lo cerró o anuló antes, no se pisa (409).
      const res = await tx.report.updateMany({
        where: { id, estado: row.estado },
        data: { severidadFinal: nuevo },
      });
      if (res.count !== 1) throw conflict();
      await tx.reportEvent.create({
        data: { reportId: id, actorId: viewer.id, deEstado: row.estado, aEstado: row.estado, nota },
      });
      return tx.report.findUniqueOrThrow({ where: { id } });
    });

    const esRoja = isRedAlert(updated);
    if (updated.estado === 'ENVIADO') {
      if (esRoja && !eraRoja) this.escalation.schedule(id);
      if (!esRoja && eraRoja) this.escalation.cancel(id);
    }
    const legible = joinNotes(
      `Severidad ajustada de ${SEVERITY_LABELS[anterior]} a ${SEVERITY_LABELS[nuevo]}.`,
      body.nota,
    );
    await this.notify(updated, updated.estado, updated.estado, legible, eraRoja || esRoja);
    void emitReportEvent({
      type: 'severidadCambiada',
      reportId: id,
      actorId: viewer.id,
      report: toApiReport(updated),
      row: updated,
      en: this.now().toISOString(),
      anterior,
      nuevo,
    });
    return { report: toApiReport(updated, viewer) };
  }

  // ── Acciones del autor (HU-08, RF-25, CU-02 9b) ───────────────────────────

  /**
   * `POST /reports/:id/undo`:
   * - rojo o emergencia → no se anula; se marca como falsa alarma y sigue activo (HU-08 c. 3);
   * - dentro de 10 s → ANULADO "deshecho por el autor" y `report:voided` (HU-08 c. 1);
   * - pasados 10 s → 409 con un mensaje amable (HU-08 c. 2).
   */
  async undo(viewer: ReportViewer, id: string) {
    const row = await this.loadOwn(viewer, id, 'deshacerlo');
    if (row.estado === 'BORRADOR') {
      throw new ReportServiceError(
        409,
        'aun_no_enviado',
        'Este reporte todavía no se envió. Si no quieres enviarlo, di "cancelar".',
      );
    }
    if (row.estado === 'ANULADO') {
      // Reintento (por ejemplo, de la cola offline): se responde lo mismo sin otro evento.
      if (await this.hasEvent(id, UNDO_NOTE)) return { report: toApiReport(row, viewer) };
      throw new ReportServiceError(409, 'ya_anulado', 'Este reporte ya fue anulado.');
    }
    if (row.estado === 'CERRADO') {
      throw new ReportServiceError(409, 'ya_cerrado', 'Este reporte ya fue atendido y cerrado.');
    }
    if (isRedAlert(row)) return this.markFalseAlarm(viewer, row);

    if (this.now().getTime() - sentAt(row).getTime() > UNDO_WINDOW_MS) {
      throw new ReportServiceError(
        409,
        'fuera_de_plazo',
        'Ya pasaron 10 segundos. Pídele a tu supervisor que lo anule; el reporte queda en tu historial.',
        { deshacerHasta: new Date(sentAt(row).getTime() + UNDO_WINDOW_MS).toISOString() },
      );
    }
    const result = await this.transition(row, 'ANULADO', viewer.id, UNDO_NOTE);
    await this.emitVoided(result.row, 'deshacer');
    return { report: toApiReport(result.row, viewer) };
  }

  /** `POST /reports/:id/cancel`: el autor descarta su borrador (BORRADOR → ANULADO). */
  async cancel(viewer: ReportViewer, id: string) {
    const row = await this.loadOwn(viewer, id, 'cancelarlo');
    if (row.estado === 'ANULADO' && (await this.hasEvent(id, CANCEL_NOTE))) {
      return { report: toApiReport(row, viewer) };
    }
    if (row.estado !== 'BORRADOR') {
      throw new ReportServiceError(
        409,
        'no_es_borrador',
        `Este reporte ya está ${STATE_LABELS[row.estado]}; solo se puede cancelar un borrador.`,
        { estado: row.estado },
      );
    }
    const result = await transitionReport(id, 'ANULADO', viewer.id, CANCEL_NOTE, {
      prisma: this.prisma,
      now: this.now,
    });
    // El borrador nunca llegó a la sala: solo se avisa a los otros dispositivos del autor.
    await this.safely(
      () =>
        emitToUser(result.row.autorId, 'report:updated', {
          report: toApiReport(result.row, viewer),
          deEstado: result.deEstado,
          aEstado: result.aEstado,
          nota: CANCEL_NOTE,
        }),
      id,
    );
    return { report: toApiReport(result.row, viewer) };
  }

  // ── Emergencia (HU-07, CU-04, RF-10, RF-11) ───────────────────────────────

  /** `POST /reports/emergency`: reporte rojo en ENVIADO, sin LLM, a la sala y a la brigada. */
  async emergency(viewer: ReportViewer, body: EmergencyRequest): Promise<EmergencyResponse> {
    const found = await getActiveUserWithProfile(this.prisma, viewer.id);
    if (!found) {
      throw new ReportServiceError(
        401,
        'usuario_inactivo',
        'Tu sesión ya no es válida. Vuelve a ingresar con tu fotocheck.',
      );
    }
    const { user, profile } = found;
    const sala = await resolveAssignedRoom(this.prisma, user, profile);

    // Zona actual: la indicada (si existe) o la de su sala. Nunca se inventa.
    const zonaIndicada = body.zonaActual
      ? await this.prisma.zone.findUnique({ where: { id: body.zonaActual } })
      : null;
    const zonaId = zonaIndicada?.id ?? sala?.zonaId ?? null;
    const salaZona =
      zonaIndicada && sala
        ? await this.prisma.room.findUnique({
            where: { zonaId_turnoId: { zonaId: zonaIndicada.id, turnoId: sala.turnoId } },
          })
        : null;
    const roomId = salaZona?.id ?? sala?.id ?? user.roomId;

    // Sin LLM: el tipo sale del clasificador por reglas (local) si el operario dijo algo.
    const texto = body.texto?.trim() ?? '';
    const tipo = texto ? classifyByRules(texto).tipo : 'otro';
    const protocolo = await findProtocol(tipo, texto || undefined, this.prisma);
    const protocoloId = isGenericProtocol(protocolo) ? null : protocolo.id;
    const now = this.now();

    const row = await this.prisma.report.create({
      data: {
        autorId: viewer.id,
        zonaId,
        roomId,
        tipo,
        ubicacion: body.ubicacion ?? null,
        descripcion: texto ? texto.slice(0, 500) : EMERGENCY_PLACEHOLDER,
        transcripcion: texto,
        severidadIA: 'rojo',
        severidadFinal: null,
        confianza: 1,
        fuenteTriage: 'emergencia',
        emergencia: true,
        anonimo: false,
        provisional: false,
        estado: 'ENVIADO',
        enviadoEn: now,
        protocoloId,
        eventos: {
          create: { actorId: viewer.id, deEstado: null, aEstado: 'ENVIADO', nota: EMERGENCY_NOTE },
        },
      },
    });

    const apiProtocol = protocoloId ? protocolo : null;
    await this.emitEmergency(row, apiProtocol);
    this.escalation.schedule(row.id);

    void emitReportEvent({
      type: 'emergencia',
      reportId: row.id,
      actorId: viewer.id,
      report: toApiReport(row),
      row,
      en: now.toISOString(),
      protocoloId,
    });

    return {
      report: toApiReport(row, viewer),
      protocolo: apiProtocol,
      instrucciones: selfProtectionSteps(apiProtocol),
    };
  }

  /** `PATCH /reports/:id/emergency`: agrega lo que el operario dijo después (CU-04, paso 6). */
  async completeEmergency(viewer: ReportViewer, id: string, body: EmergencyDetailsRequest) {
    const row = await this.loadOwn(viewer, id, 'completarlo');
    if (!row.emergencia) {
      throw new ReportServiceError(
        409,
        'no_es_emergencia',
        'Este reporte no es una emergencia. Para cambiar un borrador, di "corregir".',
      );
    }
    if (row.estado === 'CERRADO' || row.estado === 'ANULADO') {
      throw new ReportServiceError(
        409,
        'reporte_finalizado',
        `Esta emergencia ya está ${STATE_LABELS[row.estado]}; no se puede completar.`,
      );
    }

    const texto = body.texto;
    const sinDescripcion = row.descripcion === EMERGENCY_PLACEHOLDER;
    const data: Prisma.ReportUncheckedUpdateInput = {
      descripcion: (sinDescripcion ? texto : `${row.descripcion} ${texto}`).slice(0, 500),
      transcripcion: row.transcripcion ? `${row.transcripcion} ${texto}` : texto,
    };
    if (body.ubicacion !== undefined) data.ubicacion = body.ubicacion;
    if (body.personasAfectadas !== undefined) data.personasAfectadas = body.personasAfectadas;
    if (!row.tipo || row.tipo === 'otro') {
      const tipo = classifyByRules(texto).tipo;
      if (tipo !== 'otro') {
        data.tipo = tipo;
        const protocolo = await findProtocol(tipo, texto, this.prisma);
        data.protocoloId = isGenericProtocol(protocolo) ? null : protocolo.id;
      }
    }

    const nota = 'Descripción agregada por el autor.';
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.reportEvent.create({
        data: { reportId: id, actorId: viewer.id, deEstado: row.estado, aEstado: row.estado, nota },
      });
      return tx.report.update({ where: { id }, data });
    });
    await this.notify(updated, row.estado, updated.estado, nota);
    return { report: toApiReport(updated, viewer) };
  }

  // ── Dashboard (HU-15 c. 3, RF-14) ─────────────────────────────────────────

  /**
   * `GET /rooms/:id/reports` (id o slug de la sala): rojo → ámbar → verde y luego el más antiguo
   * primero. Sin filtro de estado oculta los borradores y los anulados.
   */
  async listRoom(viewer: ReportViewer, roomIdOrSlug: string, query: RoomReportsQuery) {
    if (viewer.role === 'brigada') return this.listBrigade(viewer, roomIdOrSlug);
    const room = await this.prisma.room.findFirst({
      where: { OR: [{ id: roomIdOrSlug }, { slug: roomIdOrSlug.replace(/^room:/, '') }] },
    });
    if (!room) {
      throw new ReportServiceError(404, 'sala_no_encontrada', 'No encontramos esa sala.');
    }
    // Los borradores son del operario: la sala nunca los ve.
    if (query.estado === 'BORRADOR') return [];
    const rows = await this.prisma.report.findMany({
      where: {
        roomId: room.id,
        estado: query.estado ?? { notIn: [...DASHBOARD_HIDDEN_STATES] },
        ...(query.tipo ? { tipo: query.tipo } : {}),
        ...(query.zonaId ? { zonaId: query.zonaId } : {}),
      },
    });
    return rows
      .filter((r) => !query.severidad || effectiveSeverity(r) === query.severidad)
      .sort(compareForSupervisor)
      .map((r) => toApiReport(r, viewer));
  }

  /** Brigada (RF-11): alertas de peligro de todas las salas, sin borradores ni anuladas. */
  private async listBrigade(viewer: ReportViewer, id: string) {
    if (id !== 'brigada') {
      throw new ReportServiceError(
        403,
        'solo_brigada',
        'La brigada solo ve las alertas de peligro.',
      );
    }
    const rows = await this.prisma.report.findMany({
      where: { estado: { notIn: [...DASHBOARD_HIDDEN_STATES] } },
    });
    const acciones = await this.brigadeActions();
    return rows
      .filter((r) => isRedAlert(r) || acciones.has(r.id))
      .sort(compareForBrigade)
      .map((r) => forBrigade(toApiReport(r, viewer), acciones.get(r.id)));
  }

  /** Reportes asignados a la brigada → acción pedida (la última si hay varias). */
  private async brigadeActions(reportId?: string): Promise<Map<string, string>> {
    const rows = await this.prisma.correctiveAction.findMany({
      where: {
        ...(reportId ? { reportId } : {}),
        responsable: { contains: 'brigada', mode: 'insensitive' },
      },
      orderBy: { creadoEn: 'asc' },
    });
    return new Map(rows.map((a) => [a.reportId, a.accion]));
  }

  // ── Ayuda (RF-19, CU-06 4b) ───────────────────────────────────────────────

  /** `POST /rooms/me/help`: avisa a la sala del operario con `help:request`. */
  async help(viewer: ReportViewer, body: HelpRequest): Promise<HelpResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: viewer.id } });
    if (!user || !user.activo) {
      throw new ReportServiceError(
        401,
        'usuario_inactivo',
        'Tu sesión ya no es válida. Vuelve a ingresar con tu fotocheck.',
      );
    }
    const room = user.roomId
      ? await this.prisma.room.findUnique({ where: { id: user.roomId } })
      : null;
    if (!room) {
      throw new ReportServiceError(
        409,
        'sin_sala',
        'Todavía no estás en una sala. Di en qué zona estás y vuelve a pedir ayuda.',
      );
    }
    const mensaje = body?.mensaje?.trim();
    try {
      const channel = await emitToRoom(room.id, 'help:request', {
        operario: { id: user.id, nombre: user.nombre },
        ...(mensaje ? { mensaje } : {}),
      });
      return { enviado: true, room: channel, salaId: room.id };
    } catch (err) {
      this.log?.error({ err, userId: user.id }, 'No se pudo enviar el aviso de ayuda');
      throw new ReportServiceError(
        503,
        'aviso_no_enviado',
        'No pudimos avisar a tu supervisor. Búscalo o usa la radio.',
      );
    }
  }

  // ── Escalamiento (CU-04 5a) ───────────────────────────────────────────────

  /** Reemite la alerta roja sin acuse y avisa a los demás supervisores conectados. */
  async escalate(reportId: string, intento: number): Promise<boolean> {
    const row = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!row || row.estado !== 'ENVIADO') return false;

    const room = row.roomId
      ? await this.prisma.room.findUnique({ where: { id: row.roomId } })
      : null;
    const channel = room ? roomChannel(room.slug) : null;
    const supervisores = await this.connectedSupervisors(channel);

    if (row.emergencia) {
      const protocolo = row.protocoloId
        ? await getProtocolById(row.protocoloId, this.prisma)
        : null;
      const payload = { report: toApiReport(row), protocolo };
      await this.emitEmergency(row, protocolo);
      for (const userId of supervisores) {
        await this.safely(() => emitToUser(userId, 'alert:emergency', payload), row.id);
      }
    } else {
      const payload = { report: toApiReport(row) };
      if (row.roomId)
        await this.safely(() => emitToRoom(row.roomId!, 'report:new', payload), row.id);
      await this.safely(() => emitToBrigade('report:new', payload), row.id);
      for (const userId of supervisores) {
        await this.safely(() => emitToUser(userId, 'report:new', payload), row.id);
      }
    }

    const segundos = Math.round(this.escalation.delayMs / 1000);
    await this.prisma.reportEvent.create({
      data: {
        reportId,
        actorId: null,
        deEstado: row.estado,
        aEstado: row.estado,
        nota: `Sin acuse en ${segundos} s: se reenvió la alerta (intento ${intento}) y se avisó a ${supervisores.length} supervisor(es) más.`,
      },
    });
    void emitReportEvent({
      type: 'escalado',
      reportId,
      actorId: null,
      report: toApiReport(row),
      row,
      en: this.now().toISOString(),
      intento,
      supervisores,
    });
    return true;
  }

  // ── Internos ──────────────────────────────────────────────────────────────

  /** Reporte visible para supervisión: existe y ya fue enviado (los borradores son del operario). */
  private async loadForSupervision(id: string): Promise<DbReport> {
    const row = await this.prisma.report.findUnique({ where: { id } });
    if (!row) throw notFound();
    if (row.estado === 'BORRADOR') {
      throw new ReportServiceError(
        409,
        'aun_no_enviado',
        'Este reporte todavía es un borrador del operario; aún no se envió.',
      );
    }
    return row;
  }

  private async loadOwn(viewer: ReportViewer, id: string, accion: string): Promise<DbReport> {
    const row = await this.prisma.report.findUnique({ where: { id } });
    if (!row) throw notFound();
    if (row.autorId !== viewer.id) throw notAuthor(accion);
    return row;
  }

  private async hasEvent(reportId: string, nota: string): Promise<boolean> {
    return (await this.prisma.reportEvent.count({ where: { reportId, nota } })) > 0;
  }

  /** `transitionReport` + acuse (`report:updated` a sala, brigada si es rojo y autor). */
  private async transition(
    row: DbReport,
    to: ReportState,
    actorId: string,
    nota: string | null,
    severidadFinal?: Severity,
    keepUpdatedAt = false,
  ): Promise<TransitionResult> {
    const result = await transitionReport(row.id, to, actorId, nota, {
      prisma: this.prisma,
      now: this.now,
      data: severidadFinal ? { severidadFinal } : {},
    });
    if (keepUpdatedAt) {
      result.row = await this.prisma.report.update({
        where: { id: row.id },
        data: { actualizadoEn: row.actualizadoEn },
      });
    }
    await this.notify(result.row, result.deEstado, result.aEstado, nota);
    return result;
  }

  private async markFalseAlarm(viewer: ReportViewer, row: DbReport) {
    if (await this.hasEvent(row.id, FALSE_ALARM_NOTE)) {
      return { report: toApiReport(row, viewer) };
    }
    await this.prisma.reportEvent.create({
      data: {
        reportId: row.id,
        actorId: viewer.id,
        deEstado: row.estado,
        aEstado: row.estado,
        nota: FALSE_ALARM_NOTE,
      },
    });
    await this.notify(row, row.estado, row.estado, FALSE_ALARM_NOTE);
    void emitReportEvent({
      type: 'falsaAlarma',
      reportId: row.id,
      actorId: viewer.id,
      report: toApiReport(row),
      row,
      en: this.now().toISOString(),
      nota: FALSE_ALARM_NOTE,
    });
    return { report: toApiReport(row, viewer) };
  }

  /**
   * Acuse de un cambio: a la sala, a la brigada (si es rojo, o si `brigada` lo pide) y al autor
   * (HU-16 c. 3).
   */
  private async notify(
    row: DbReport,
    deEstado: ReportState,
    aEstado: ReportState,
    nota: string | null,
    brigada = isRedAlert(row),
  ): Promise<void> {
    const sala = { report: toApiReport(row), deEstado, aEstado, nota };
    if (row.roomId)
      await this.safely(() => emitToRoom(row.roomId!, 'report:updated', sala), row.id);
    const accion = (await this.brigadeActions(row.id)).get(row.id);
    if (brigada || accion) {
      const payload = { ...sala, report: forBrigade(sala.report, accion) };
      await this.safely(() => emitToBrigade('report:updated', payload), row.id);
    }
    const autor = { ...sala, report: toApiReport(row, { id: row.autorId, role: 'operario' }) };
    await this.safely(() => emitToUser(row.autorId, 'report:updated', autor), row.id);
  }

  private async emitVoided(row: DbReport, motivo: VoidReason): Promise<void> {
    const payload = { reportId: row.id, motivo };
    if (row.roomId)
      await this.safely(() => emitToRoom(row.roomId!, 'report:voided', payload), row.id);
    if (isRedAlert(row) || (await this.brigadeActions(row.id)).has(row.id)) {
      await this.safely(() => emitToBrigade('report:voided', payload), row.id);
    }
  }

  private async emitEmergency(row: DbReport, protocolo: Protocol | null): Promise<void> {
    const payload = { report: toApiReport(row), protocolo };
    if (row.roomId) {
      await this.safely(() => emitToRoom(row.roomId!, 'alert:emergency', payload), row.id);
    }
    await this.safely(() => emitToBrigade('alert:emergency', payload), row.id);
  }

  /** Un fallo del tiempo real se registra y no rompe la petición (el cambio ya está guardado). */
  private async safely(fn: () => unknown, reportId: string): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.log?.error({ err, reportId }, 'No se pudo emitir el evento en tiempo real');
    }
  }
}

/** Hasta 3 pasos del protocolo o, si no hay, las instrucciones generales de autoprotección. */
export function selfProtectionSteps(protocolo: Protocol | null): string[] {
  const pasos = protocolo?.pasosInmediatos.slice(0, MAX_IMMEDIATE_STEPS) ?? [];
  return pasos.length > 0 ? pasos : [...SELF_PROTECTION_STEPS];
}
