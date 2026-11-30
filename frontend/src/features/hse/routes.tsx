import { lazy } from 'react';
import type { FeatureRoute } from '../../app/featureRoutes';
import { LazyBoundary } from '../../app/LazyBoundary';
import { RequireSession } from '../../app/session';

/**
 * H01 se carga bajo demanda (EVF.5): el operario nunca la abre, así que sus gráficos no entran en
 * el *chunk* inicial que descarga el celular.
 */
const H01Indicators = lazy(() =>
  import('./H01Indicators').then((m) => ({ default: m.H01Indicators })),
);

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
        <LazyBoundary label="Cargando los indicadores HSE…">
          <H01Indicators />
        </LazyBoundary>
      </RequireSession>
    ),
    roles: ['hse'],
    platforms: ['desktop'],
  },
];
