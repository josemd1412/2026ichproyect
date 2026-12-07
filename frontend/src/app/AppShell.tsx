import { createContext, useContext } from 'react';
import { NavLink, Outlet, useMatches } from 'react-router-dom';
import { DesktopShell, MobileShell } from '../layouts';
import { isRouteAllowed } from './featureRoutes';
import type { RegisteredRoute } from './featureRoutes';
import { ROLE_LABELS, selectPlatform } from './platform';
import type { Platform } from './platform';
import { useSession } from './session';
import { useViewportWidth } from './useViewportWidth';

const PlatformContext = createContext<Platform>('mobile');

/** Interfaz activa (`mobile` o `desktop`) para las pantallas dentro del shell. */
export function usePlatform(): Platform {
  return useContext(PlatformContext);
}

interface RouteHandle {
  fullScreen?: boolean;
}

/**
 * Ruta raíz: elige `MobileShell` o `DesktopShell` según el rol y el ancho (≥ 1280 px → desktop
 * para supervisor y HSE; el operario siempre en celular) y renderiza la pantalla activa dentro.
 */
export function AppShell({ routes }: { routes: readonly RegisteredRoute[] }) {
  const session = useSession();
  const { role, zone, shift } = session;
  const width = useViewportWidth();
  const platform = selectPlatform(role, width);
  const matches = useMatches();
  const fullScreen = matches.some((m) => (m.handle as RouteHandle | undefined)?.fullScreen);

  const content = (
    <PlatformContext.Provider value={platform}>
      <Outlet />
    </PlatformContext.Provider>
  );

  if (platform === 'mobile') {
    return (
      <MobileShell
        zone={zone}
        shift={shift}
        fullScreen={fullScreen}
        signedIn={session.isAuthenticated}
        showReports={role === 'operario'}
      >
        {content}
      </MobileShell>
    );
  }

  const navRoutes = routes.filter((r) => r.title && isRouteAllowed(r, role, platform));
  return (
    <DesktopShell
      roleLabel={ROLE_LABELS[role]}
      zone={zone}
      shift={shift}
      nav={
        <ul>
          <li>
            <NavLink to="/" end>
              Inicio
            </NavLink>
          </li>
          {navRoutes.map((r) => (
            <li key={r.path}>
              <NavLink to={r.path}>{r.title}</NavLink>
            </li>
          ))}
        </ul>
      }
    >
      {content}
    </DesktopShell>
  );
}
