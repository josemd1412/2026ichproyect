import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { RequireSession, useSession } from '../../app/session';
import type { UseRealtime } from '../../core/realtime';
import { AlertLayer } from './S02AlertOverlay';
import { useSupervisorStore } from './supervisorStore';
import { useSupervisorSync } from './useSupervisorSync';
import './supervisor.css';

const RealtimeContext = createContext<UseRealtime | null>(null);

/** Estado del tiempo real (canal, presencia, conexión) dentro de una pantalla del supervisor. */
export function useSupervisorRealtime(): UseRealtime {
  const value = useContext(RealtimeContext);
  if (!value) throw new Error('useSupervisorRealtime debe usarse dentro de <SupervisorScreen>.');
  return value;
}

function SupervisorFrame({ children }: { children: ReactNode }) {
  const realtime = useSupervisorSync();
  const { sala } = useSession();
  const blocked = useSupervisorStore((s) => s.blocking.length > 0);
  return (
    <RealtimeContext.Provider value={realtime}>
      {/* Con una alerta roja abierta, el resto de la pantalla queda inerte (S02 bloqueante). */}
      <div className="sm-supervisor" inert={blocked} aria-hidden={blocked || undefined}>
        {children}
      </div>
      <AlertLayer sala={sala} presence={realtime.presence} />
    </RealtimeContext.Provider>
  );
}

/**
 * Envoltorio de las pantallas del supervisor (S01, S03): exige sesión, conecta el tiempo real a la
 * sala, mantiene el *store* al día y muestra las alertas entrantes (S02) en cualquier pantalla.
 * FE8 (desktop) lo reutiliza alrededor de su dashboard completo.
 */
export function SupervisorScreen({ children }: { children: ReactNode }) {
  return (
    <RequireSession>
      <SupervisorFrame>{children}</SupervisorFrame>
    </RequireSession>
  );
}
