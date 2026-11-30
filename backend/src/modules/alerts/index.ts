/**
 * Interfaz pública del módulo de alertas (BE8), para BE10, BE11, BE12 y el frontend (vía contrato):
 *
 *   // Eventos de dominio nuevos en el bus de reportes (declaration merging):
 *   onReportEvent('emergencia', (e) => …);
 *   onReportEvent('escalado', (e) => …);
 *   onReportEvent('falsaAlarma', (e) => …);
 *   onReportEvent('severidadCambiada', (e) => …);   // EVF.6
 *
 * Las rutas se registran solas desde `routes.ts` (ver la lista en ese archivo).
 */
import './events';

export {
  ESCALATION_DELAY_MS,
  ESCALATION_MAX_ATTEMPTS,
  EscalationScheduler,
  systemClock,
  type AlertClock,
  type EscalationOptions,
} from './escalation';
export {
  AlertsService,
  CANCEL_NOTE,
  EMERGENCY_NOTE,
  EMERGENCY_PLACEHOLDER,
  FALSE_ALARM_NOTE,
  SELF_PROTECTION_STEPS,
  UNDO_NOTE,
  selfProtectionSteps,
  type AlertsLogger,
  type AlertsServiceOptions,
} from './service';
export type { AlertRoutesOptions } from './routes';
