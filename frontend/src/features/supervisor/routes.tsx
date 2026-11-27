import type { FeatureRoute } from '../../app/featureRoutes';
import { DashboardScreen } from './S01Dashboard';
import { ReportDetailScreen } from './S03ReportDetail';
import { SupervisorScreen } from './SupervisorScreen';

/**
 * Rutas del supervisor (FE4). Roles de interfaz `supervisor` (incluye a la brigada, que FE2 mapea
 * a esta interfaz) y `hse`. Sin `platforms`: en ≥ 1280 px se ve la misma interfaz móvil dentro del
 * `DesktopShell` hasta que FE8 agregue el dashboard completo (puede elegir la vista con
 * `usePlatform()` dentro de estas mismas rutas).
 */
export const routes: FeatureRoute[] = [
  {
    path: '/supervisor',
    title: 'Alertas del turno',
    element: (
      <SupervisorScreen>
        <DashboardScreen />
      </SupervisorScreen>
    ),
    roles: ['supervisor', 'hse'],
  },
  {
    path: '/supervisor/reporte/:id',
    element: (
      <SupervisorScreen>
        <ReportDetailScreen />
      </SupervisorScreen>
    ),
    roles: ['supervisor', 'hse'],
  },
];
