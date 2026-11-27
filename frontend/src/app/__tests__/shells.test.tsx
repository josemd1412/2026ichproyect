import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { collectFeatureRoutes } from '../featureRoutes';
import type { FeatureRouteModule } from '../featureRoutes';
import { DESKTOP_MIN_WIDTH, selectPlatform } from '../platform';
import type { Role } from '../platform';
import { renderApp, setViewportWidth } from './renderApp';

const fixtureModules = import.meta.glob<FeatureRouteModule>('./fixtures/features/*/routes.tsx', {
  eager: true,
});

afterEach(cleanup);

function currentShell(): string | null {
  return document.querySelector('[data-shell]')?.getAttribute('data-shell') ?? null;
}

describe('selectPlatform', () => {
  it.each<[Role, number, 'mobile' | 'desktop']>([
    ['operario', 360, 'mobile'],
    ['operario', 1920, 'mobile'],
    ['supervisor', 390, 'mobile'],
    ['supervisor', DESKTOP_MIN_WIDTH - 1, 'mobile'],
    ['supervisor', DESKTOP_MIN_WIDTH, 'desktop'],
    ['hse', 1440, 'desktop'],
    ['hse', 430, 'mobile'],
  ])('%s a %i px → %s', (role, width, expected) => {
    expect(selectPlatform(role, width)).toBe(expected);
  });
});

describe('elección de shell', () => {
  it('el operario usa MobileShell aunque la pantalla sea ancha', async () => {
    renderApp({ role: 'operario', width: 1920 });
    await screen.findByRole('heading', { name: 'SafeMine Hands-Free' });
    expect(currentShell()).toBe('mobile');
    expect(screen.getByText('Zona')).toBeTruthy();
    expect(screen.getByText('Turno')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/En línea|Sin conexión/);
  });

  it('el supervisor en campo (celular) usa MobileShell', async () => {
    renderApp({ role: 'supervisor', width: 390 });
    await screen.findByRole('heading', { name: 'SafeMine Hands-Free' });
    expect(currentShell()).toBe('mobile');
  });

  it('supervisor y HSE usan DesktopShell desde 1280 px, con navegación', async () => {
    renderApp({
      role: 'hse',
      width: 1280,
      routes: collectFeatureRoutes(fixtureModules),
    });
    await screen.findByRole('heading', { name: 'SafeMine Hands-Free' });
    expect(currentShell()).toBe('desktop');
    const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(nav.textContent).toContain('Panel de ejemplo');
    expect(nav.textContent).not.toContain('Pantalla de ejemplo');
  });

  it('cambia de shell al redimensionar la ventana', async () => {
    renderApp({ role: 'supervisor', width: 1366 });
    await screen.findByRole('heading', { name: 'SafeMine Hands-Free' });
    expect(currentShell()).toBe('desktop');
    act(() => setViewportWidth(800));
    expect(currentShell()).toBe('mobile');
  });
});
