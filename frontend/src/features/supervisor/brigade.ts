import type { Report } from '@safemine/shared';
import { useSession } from '../../app/session';
import { useSessionStore } from '../../core/store';
import { zoneLabel } from './labels';
import { useSupervisorStore } from './supervisorStore';

/** Identificador con el que la brigada pide sus alertas (peligro, de todas las salas). */
export const BRIGADE_LIST_ID = 'brigada';

/** La brigada usa la interfaz del supervisor, pero solo ve alertas de peligro y da "Recibido". */
export function useIsBrigade(): boolean {
  return useSessionStore((s) => s.user?.rol === 'brigada');
}

/** Nombre de la zona de un reporte: del catálogo (brigada) o de la sala propia. */
export function useZoneLabel(): (report: Report) => string {
  const { sala } = useSession();
  const names = useSupervisorStore((s) => s.zoneNames);
  return (report) => (report.zonaId && names[report.zonaId]) || zoneLabel(report, sala);
}
