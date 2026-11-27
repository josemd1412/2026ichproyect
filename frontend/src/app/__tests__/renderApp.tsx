import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { seedSession } from '../../core/store/testing';
import { ThemeProvider } from '../../design-system';
import type { RegisteredRoute } from '../featureRoutes';
import type { Role } from '../platform';
import { buildAppRoutes } from '../router';
import { SessionProvider } from '../session';

/** Ajusta el ancho de la ventana de jsdom. */
export function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  window.dispatchEvent(new Event('resize'));
}

interface RenderAppOptions {
  routes?: readonly RegisteredRoute[];
  /** Rol de la sesión simulada. `null`: sin sesión (P00 ya aceptado). */
  role?: Role | null;
  /** Si es `false`, no toca el *store* de sesión (el test lo prepara). */
  seed?: boolean;
  width?: number;
  path?: string;
}

/** Renderiza la app completa (tema, sesión, router en memoria) para tests. */
export function renderApp({
  routes = [],
  role = 'operario',
  seed = true,
  width = 390,
  path = '/',
}: RenderAppOptions = {}) {
  setViewportWidth(width);
  if (seed) seedSession(role ?? undefined);
  const router = createMemoryRouter(buildAppRoutes(routes), { initialEntries: [path] });
  const view = render(
    <ThemeProvider>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </ThemeProvider>,
  );
  return { ...view, router };
}
