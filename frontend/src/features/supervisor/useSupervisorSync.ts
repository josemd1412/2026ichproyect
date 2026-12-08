import { useEffect } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../core/api';
import {
  useRealtime,
  useRealtimeEvent,
  useRealtimeReconnect,
  type UseRealtime,
} from '../../core/realtime';
import { BRIGADE_LIST_ID, useIsBrigade } from './brigade';
import { isRedAlert } from './labels';
import { useSupervisorStore } from './supervisorStore';

/**
 * Mantiene al día el *store* del supervisor (CU-07, HU-15):
 * - carga los reportes de la sala al entrar y al reconectar;
 * - `report:new` → agrega la tarjeta y avisa (rojo: S02 bloqueante; ámbar/verde: aviso superior);
 * - `alert:emergency` → S02 bloqueante con el protocolo;
 * - `report:updated` → refleja el nuevo estado; `report:voided` → quita la tarjeta;
 * - `help:request` → aviso "{operario} pide ayuda".
 * La brigada no tiene sala: carga las alertas de peligro de todas y los nombres de las zonas.
 */
export function useSupervisorSync(): UseRealtime {
  const { sala } = useSession();
  const brigade = useIsBrigade();
  const roomId = brigade ? BRIGADE_LIST_ID : (sala?.id ?? null);
  const realtime = useRealtime();
  const store = useSupervisorStore;

  useEffect(() => {
    if (roomId) void store.getState().load(roomId);
  }, [roomId, store]);

  useEffect(() => {
    if (!brigade) return;
    api
      .call('listZones')
      .then((res) =>
        store.setState({ zoneNames: Object.fromEntries(res.zonas.map((z) => [z.id, z.nombre])) }),
      )
      .catch(() => undefined);
  }, [brigade, store]);

  useRealtimeReconnect(() => {
    if (roomId) void store.getState().load(roomId);
  });

  useRealtimeEvent('report:new', ({ report }) => {
    const s = store.getState();
    s.upsert(report);
    // Asignación a la brigada: aviso a pantalla completa aunque la alerta ya estuviera recibida.
    if (brigade && report.accionBrigada) {
      s.pushBlocking({ report, protocolo: null });
      return;
    }
    if (report.estado !== 'ENVIADO') return;
    if (isRedAlert(report)) s.pushBlocking({ report, protocolo: null });
    else s.pushNotice({ kind: 'report', id: `report-${report.id}`, report });
  });

  useRealtimeEvent('alert:emergency', ({ report, protocolo }) => {
    const s = store.getState();
    s.upsert(report);
    if (report.estado === 'ENVIADO') s.pushBlocking({ report, protocolo });
  });

  useRealtimeEvent('report:updated', ({ report }) => {
    const s = store.getState();
    // A la brigada le deja de interesar una alerta que ya no es de peligro.
    const assigned =
      report.accionBrigada ?? s.reports.find((r) => r.id === report.id)?.accionBrigada;
    if (report.estado === 'ANULADO' || (brigade && !isRedAlert(report) && !assigned))
      s.remove(report.id);
    else s.upsert(report);
  });

  useRealtimeEvent('report:voided', ({ reportId }) => {
    store.getState().remove(reportId);
  });

  useRealtimeEvent('help:request', ({ operario, mensaje }) => {
    store.getState().pushNotice({
      kind: 'help',
      id: `help-${operario.id}-${Date.now()}`,
      operario,
      mensaje,
    });
  });

  return realtime;
}
