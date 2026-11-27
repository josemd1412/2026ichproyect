// Feature de ejemplo SOLO para tests: muestra cómo una feature registra sus rutas.
import type { FeatureRoute } from '../../../../featureRoutes';

export const routes: FeatureRoute[] = [
  {
    path: '/demo',
    title: 'Pantalla de ejemplo',
    element: <h1>Pantalla de ejemplo</h1>,
    roles: ['operario'],
    platforms: ['mobile'],
  },
];
