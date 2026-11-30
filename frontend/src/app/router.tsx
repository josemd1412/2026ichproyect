import { useState } from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { AppShell } from './AppShell';
import { discoverFeatureRoutes } from './featureRoutes';
import type { RegisteredRoute } from './featureRoutes';
import { LazyBoundary } from './LazyBoundary';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteGuard } from './RouteGuard';

/**
 * Árbol de rutas: el shell como raíz, el inicio, las rutas de las features (cada una protegida
 * por rol y plataforma) y la página 404 al final.
 */
export function buildAppRoutes(featureRoutes: readonly RegisteredRoute[]): RouteObject[] {
  return [
    {
      path: '/',
      element: <AppShell routes={featureRoutes} />,
      children: [
        { index: true, element: <HomePage routes={featureRoutes} /> },
        ...featureRoutes.map((route): RouteObject => ({
          path: route.path,
          // `LazyBoundary` permite que una feature registre elementos con `React.lazy` (EVF.5)
          // aunque no ponga su propio `Suspense`.
          element: (
            <RouteGuard route={route}>
              <LazyBoundary>{route.element}</LazyBoundary>
            </RouteGuard>
          ),
          handle: { fullScreen: route.fullScreen ?? false, feature: route.feature },
        })),
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

/** Router de la aplicación con las rutas descubiertas en `src/features/*\/routes.tsx`. */
export function AppRouter() {
  const [router] = useState(() => createBrowserRouter(buildAppRoutes(discoverFeatureRoutes())));
  return <RouterProvider router={router} />;
}
