import { useEffect } from 'react';
import { useSession } from '../../app/session';
import {
  useRealtime,
  useRealtimeEvent,
  useRealtimeReconnect,
  type UseRealtime,
} from '../../core/realtime';
import { isRedAlert } from './labels';
import { useSupervisorStore } from './supervisorStore';

/**
 * Mantiene al día el *store* del supervisor (CU-07, HU-15):
 * - carga los reportes de la sala al entrar y al reconectar;
 * - `report:new` → agrega la tarjeta y avisa (rojo: S02 bloqueante; ámbar/verde: aviso superior);
 * - `alert:emergency` → S02 bloqueante con el protocolo;
 * - `report:updated` → refleja el nuevo estado; `report:voided` → quita la tarjeta;
 * - `help:request` → aviso "{operario} pide ayuda".
 */
export function useSupervisorSync(): UseRealtime {
  const { sala } = useSession();
  const roomId = sala?.id ?? null;
  const realtime = useRealtime();
  const store = useSupervisorStore;

  useEffect(() => {
    if (roomId) void store.getState().load(roomId);
  }, [roomId, store]);

  useRealtimeReconnect(() => {
    if (roomId) void store.getState().load(roomId);
  });

  useRealtimeEvent('report:new', ({ report }) => {
    const s = store.getState();
    s.upsert(report);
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
    if (report.estado === 'ANULADO') s.remove(report.id);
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
