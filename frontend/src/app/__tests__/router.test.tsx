import { cleanup, screen } from '@testing-library/react';
import { lazy } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { collectFeatureRoutes } from '../featureRoutes';
import type { FeatureRouteModule } from '../featureRoutes';
import { renderApp } from './renderApp';

// Mismo mecanismo que discoverFeatureRoutes(), pero sobre las features de ejemplo del test.
const fixtureModules = import.meta.glob<FeatureRouteModule>('./fixtures/features/*/routes.tsx', {
  eager: true,
});

afterEach(cleanup);

describe('registro automático de rutas', () => {
  it('descubre las rutas de cada feature (export nombrado y default)', () => {
    const routes = collectFeatureRoutes(fixtureModules);
    expect(routes.map((r) => [r.feature, r.path])).toEqual([
      ['demo', '/demo'],
      ['supervision', '/supervision/panel'],
    ]);
  });

  it('rechaza dos features con la misma ruta', () => {
    const element = null;
    expect(() =>
      collectFeatureRoutes({
        '../features/a/routes.tsx': { routes: [{ path: '/x', element }] },
        '../features/b/routes.tsx': { routes: [{ path: '/x', element }] },
      }),
    ).toThrow(/"a" y "b"/);
  });

  it('el router renderiza una ruta registrada dentro del shell', async () => {
    renderApp({ routes: collectFeatureRoutes(fixtureModules), path: '/demo' });
    expect(await screen.findByRole('heading', { name: 'Pantalla de ejemplo' })).toBeTruthy();
    expect(document.querySelector('[data-shell="mobile"]')).not.toBeNull();
  });

  it('protege la ruta por rol con un mensaje amable', async () => {
    renderApp({ routes: collectFeatureRoutes(fixtureModules), role: 'supervisor', path: '/demo' });
    expect(
      await screen.findByRole('heading', { name: 'Esta pantalla es para otro perfil' }),
    ).toBeTruthy();
    expect(screen.queryByText('Pantalla de ejemplo')).toBeNull();
  });

  it('protege la ruta por plataforma', async () => {
    renderApp({
      routes: collectFeatureRoutes(fixtureModules),
      role: 'supervisor',
      width: 800,
      path: '/supervision/panel',
    });
    expect(await screen.findByRole('heading', { name: 'Ábrela en una computadora' })).toBeTruthy();
  });

  it('muestra una 404 amable para rutas desconocidas', async () => {
    renderApp({ path: '/no-existe' });
    const heading = await screen.findByRole('heading', { name: 'No encontramos esta pantalla' });
    expect(heading).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/ERROR|404/);
    expect(screen.getByRole('link', { name: 'Volver al inicio' }).getAttribute('href')).toBe('/');
  });

  it('muestra el inicio temporal en "/"', async () => {
    renderApp();
    expect(await screen.findByRole('heading', { name: 'SafeMine Hands-Free' })).toBeTruthy();
  });

  it('carga una ruta diferida con React.lazy y muestra un aviso accesible mientras llega (EVF.5)', async () => {
    let resolver: (mod: { default: () => React.JSX.Element }) => void = () => {};
    const Diferida = lazy(
      () =>
        new Promise<{ default: () => React.JSX.Element }>((resolve) => {
          resolver = resolve;
        }),
    );
    const routes = collectFeatureRoutes({
      '../features/diferida/routes.tsx': { routes: [{ path: '/diferida', element: <Diferida /> }] },
    });
    renderApp({ routes, path: '/diferida' });

    const texto = await screen.findByText('Cargando la pantalla…');
    const aviso = texto.closest('[role="status"]');
    expect(aviso?.getAttribute('aria-busy')).toBe('true');

    resolver({ default: () => <h1>Pantalla diferida</h1> });
    expect(await screen.findByRole('heading', { name: 'Pantalla diferida' })).toBeTruthy();
    expect(screen.queryByText('Cargando la pantalla…')).toBeNull();
  });
});
