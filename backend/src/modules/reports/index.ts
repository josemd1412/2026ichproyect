/**
 * Interfaz pública del módulo de reportes (BE7), para BE8, BE9, BE10, BE11 y BE13:
 *
 *   // Suscribirse a eventos de dominio desde otro módulo (sin editar `reports/`):
 *   onReportEvent('confirmado', async (e) => emitToRoom(e.row.roomId!, 'report:new', { report: e.report }));
 *   onReportEvent('corregido', (e) => aprenderVocabulario(e.actorId, e.cambios));
 *   onReportEvent('creado', (e) => registrarTelemetria(e.telemetria));
 *
 *   // Cambiar el estado con validación + ReportEvent (BE8: ack, asignar, cerrar, anular, deshacer):
 *   const { row } = await transitionReport(id, 'RECIBIDO', supervisorId, nota, { data: { severidadFinal } });
 *   return { report: toApiReport(row, { id: supervisorId, role: 'supervisor' }) };
 */
export {
  clearReportEventListeners,
  emitReportEvent,
  onReportEvent,
  setReportEventLogger,
  type ReportDomainEvent,
  type ReportDomainEventBase,
  type ReportDomainEvents,
  type ReportDomainEventType,
  type ReportEventListener,
  type ReportEventLogger,
  type ReportFieldChange,
} from './events';
export {
  SUPERVISION_ROLES,
  correctedConfirmationMode,
  missingFields,
  parseReportEventNote,
  storedConfirmationMode,
  toApiReport,
  toApiReportEvent,
  type ReportEventNote,
  type ReportViewer,
} from './mappers';
export {
  ReportServiceError,
  STATE_LABELS,
  buildDraftContext,
  confirmReport,
  correctReport,
  createDraft,
  getReportForViewer,
  listMyReports,
  transitionReport,
  type CreateDraftInput,
  type CreateDraftOptions,
  type CreateDraftResult,
  type DraftContext,
  type TransitionOptions,
  type TransitionResult,
} from './service';
export { DraftBody, type ReportRoutesOptions } from './routes';
