import type { FeatureRoute } from '../../app/featureRoutes';
import { SupervisorPlatformView } from './desktop/SupervisorPlatformView';
import { DashboardScreen } from './S01Dashboard';
import { ReportDetailScreen } from './S03ReportDetail';
import { SupervisorScreen } from './SupervisorScreen';

/**
 * Rutas del supervisor (FE4). Roles de interfaz `supervisor` (incluye a la brigada, que FE2 mapea
 * a esta interfaz) y `hse`. Sin `platforms`: `SupervisorPlatformView` (FE8) muestra en ≥ 1280 px
 * el S01 completo con el detalle S03 en un panel, y en el celular las pantallas compactas.
 */
export const routes: FeatureRoute[] = [
  {
    path: '/supervisor',
    title: 'Alertas del turno',
    element: (
      <SupervisorScreen>
        <SupervisorPlatformView mobile={<DashboardScreen />} />
      </SupervisorScreen>
    ),
    roles: ['supervisor', 'hse'],
  },
  {
    path: '/supervisor/reporte/:id',
    element: (
      <SupervisorScreen>
        <SupervisorPlatformView mobile={<ReportDetailScreen />} />
      </SupervisorScreen>
    ),
    roles: ['supervisor', 'hse'],
  },
];
