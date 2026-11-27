import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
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
  role?: Role;
  width?: number;
  path?: string;
}

/** Renderiza la app completa (tema, sesión, router en memoria) para tests. */
export function renderApp({
  routes = [],
  role = 'operario',
  width = 390,
  path = '/',
}: RenderAppOptions = {}) {
  setViewportWidth(width);
  const router = createMemoryRouter(buildAppRoutes(routes), { initialEntries: [path] });
  return render(
    <ThemeProvider>
      <SessionProvider initialRole={role}>
        <RouterProvider router={router} />
      </SessionProvider>
    </ThemeProvider>,
  );
}
