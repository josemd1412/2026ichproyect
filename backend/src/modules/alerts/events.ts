/**
 * Eventos de dominio que agrega BE8 al bus de reportes (por *declaration merging*, sin editar
 * `reports/`). Los pueden escuchar BE10 (reconocimiento), BE11 (analítica) y BE13 (telemetría):
 *
 *   onReportEvent('emergencia', (e) => …);   // emergencia enviada sin LLM (CU-04)
 *   onReportEvent('escalado', (e) => …);     // alerta roja sin acuse a los 30 s (CU-04, 5a)
 *   onReportEvent('falsaAlarma', (e) => …);  // el autor marcó su alerta roja como falsa alarma
 *   onReportEvent('severidadCambiada', (e) => …); // el supervisor fijó la severidad final (EVF.6)
 */
import type { Severity } from '@safemine/shared';

export {};

declare module '../reports/events' {
  interface ReportDomainEvents {
    /** Se creó una emergencia directamente en ENVIADO (`POST /reports/emergency`). */
    emergencia: {
      protocoloId: string | null;
    };
    /** Una alerta roja siguió sin acuse: se reemitió y se avisó a otros supervisores. */
    escalado: {
      intento: number;
      /** Ids de los supervisores conectados fuera de la sala que recibieron la alerta. */
      supervisores: string[];
    };
    /** El autor indicó que su alerta roja fue una falsa alarma; el estado sigue activo. */
    falsaAlarma: {
      nota: string;
    };
    /** El supervisor (o HSE) fijó la severidad final sin cambiar el estado (EVF.6, HU-16 c. 2). */
    severidadCambiada: {
      /** Severidad vigente antes del cambio (la final previa o la de la IA). */
      anterior: Severity;
      nuevo: Severity;
    };
  }
}
