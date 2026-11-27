import type { ReactNode } from 'react';
import { usePlatform } from '../../../app/AppShell';
import { useSupervisorStore } from '../supervisorStore';
import { SupervisorDesktop } from './SupervisorDesktop';
import { useBlockingFocusTrap } from './useFocusTrap';

/**
 * Elige la vista del supervisor según la interfaz activa (`usePlatform()`, arquitectura §4.2):
 * - 💻 `desktop` (supervisor u HSE con ventana ≥ 1280 px): S01 completo con el detalle S03 en el
 *   panel derecho, tanto en `/supervisor` como en `/supervisor/reporte/:id`.
 * - 📱 `mobile` (< 1280 px): la vista compacta de FE4 que se pasa en `mobile`.
 * En ambas, mientras la alerta roja S02 está abierta, el foco queda atrapado en ella.
 */
export function SupervisorPlatformView({ mobile }: { mobile: ReactNode }) {
  const platform = usePlatform();
  const blocked = useSupervisorStore((s) => s.blocking.length > 0);
  useBlockingFocusTrap(blocked);
  return platform === 'desktop' ? <SupervisorDesktop /> : mobile;
}
