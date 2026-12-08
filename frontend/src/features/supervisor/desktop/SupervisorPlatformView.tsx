import { lazy } from 'react';
import type { ReactNode } from 'react';
import { usePlatform } from '../../../app/AppShell';
import { LazyBoundary } from '../../../app/LazyBoundary';
import { useIsBrigade } from '../brigade';
import { useSupervisorStore } from '../supervisorStore';
import { useBlockingFocusTrap } from './useFocusTrap';

/**
 * La vista 💻 se carga bajo demanda (EVF.5): en el celular nunca se descarga, así el *chunk*
 * inicial del operario y del supervisor en campo es más liviano.
 */
const SupervisorDesktop = lazy(() =>
  import('./SupervisorDesktop').then((m) => ({ default: m.SupervisorDesktop })),
);

/**
 * Elige la vista del supervisor según la interfaz activa (`usePlatform()`, arquitectura §4.2):
 * - 💻 `desktop` (supervisor u HSE con ventana ≥ 1280 px): S01 completo con el detalle S03 en el
 *   panel derecho, tanto en `/supervisor` como en `/supervisor/reporte/:id`.
 * - 📱 `mobile` (< 1280 px): la vista compacta de FE4 que se pasa en `mobile`.
 * En ambas, mientras la alerta roja S02 está abierta, el foco queda atrapado en ella.
 */
export function SupervisorPlatformView({ mobile }: { mobile: ReactNode }) {
  const platform = usePlatform();
  const brigade = useIsBrigade();
  const blocked = useSupervisorStore((s) => s.blocking.length > 0);
  useBlockingFocusTrap(blocked);
  // La brigada atiende en campo: siempre la vista compacta.
  if (platform !== 'desktop' || brigade) return mobile;
  return (
    <LazyBoundary label="Cargando el panel del supervisor…">
      <SupervisorDesktop />
    </LazyBoundary>
  );
}
