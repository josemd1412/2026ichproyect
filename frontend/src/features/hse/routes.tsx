import type { FeatureRoute } from '../../app/featureRoutes';
import { RequireSession } from '../../app/session';
import { H01Indicators } from './H01Indicators';

/**
 * Rutas del ingeniero HSE (FE9). Rol de interfaz `hse` (incluye al administrador, que FE2 mapea a
 * esta interfaz). Solo desktop (≥ 1280 px, informe §10.1 H01 💻): en una pantalla más chica,
 * `RouteGuard` muestra el aviso "Ábrela en una computadora".
 */
export const routes: FeatureRoute[] = [
  {
    path: '/hse',
    title: 'Indicadores HSE',
    element: (
      <RequireSession>
        <H01Indicators />
      </RequireSession>
    ),
    roles: ['hse'],
    platforms: ['desktop'],
  },
];
