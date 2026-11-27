// Feature de ejemplo SOLO para tests: exporta sus rutas como default y solo existe en desktop.
import type { FeatureRoute } from '../../../../featureRoutes';

const routes: FeatureRoute[] = [
  {
    path: '/supervision/panel',
    title: 'Panel de ejemplo',
    element: <h1>Panel de ejemplo</h1>,
    roles: ['supervisor', 'hse'],
    platforms: ['desktop'],
  },
];

export default routes;
