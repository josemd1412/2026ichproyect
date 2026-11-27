import { create } from 'zustand';
import { api, toFriendlyMessage } from '../../core/api';
import { FALSE_ALARM_DONE, UNDO_DONE, UNDO_NOTICE } from './emergencyCopy';
import { upsertMyReport } from './myReports';
import { finishReport, getReportFlowDeps } from './reportFlow';

/**
 * "Deshacer" de P05 (HU-08, RF-25): `POST /api/reports/:id/undo`.
 * - Dentro de 10 s: el reporte queda ANULADO y se vuelve a P02 con "Reporte anulado".
 * - Rojo: el servidor no lo anula, lo marca como falsa alarma (criterio 3).
 * - Pasado el plazo: 409 con un mensaje amable, que se muestra y se dice (criterio 2).
 */
export interface UndoState {
  busy: boolean;
  /** Respuesta del servidor cuando no se pudo deshacer. */
  message: string | null;
}

export const useUndo = create<UndoState>()(() => ({ busy: false, message: null }));

export async function undoSentReport(reportId: string): Promise<boolean> {
  if (useUndo.getState().busy) return false;
  const output = getReportFlowDeps().output();
  useUndo.setState({ busy: true, message: null });
  try {
    const res = await api.call('undoReport', { params: { id: reportId }, body: {} });
    upsertMyReport(res.report);
    useUndo.setState({ busy: false, message: null });
    if (res.report.estado === 'ANULADO') {
      finishReport(UNDO_NOTICE);
      void output.speak(UNDO_DONE);
    } else {
      // Alerta roja: sigue activa con la nota "falsa alarma".
      finishReport(FALSE_ALARM_DONE);
      void output.speak(FALSE_ALARM_DONE);
    }
    return true;
  } catch (failure) {
    const message = toFriendlyMessage(failure);
    useUndo.setState({ busy: false, message });
    void output.speak(message);
    return false;
  }
}

export function resetUndo(): void {
  useUndo.setState({ busy: false, message: null });
}
