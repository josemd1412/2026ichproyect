import type { ReactNode } from 'react';
import { usePlatform } from './AppShell';
import { isRouteAllowed } from './featureRoutes';
import type { FeatureRoute } from './featureRoutes';
import { UnavailablePage } from './pages/UnavailablePage';
import { useSession } from './session';

/**
 * Muestra la pantalla solo si el rol y la interfaz actuales la permiten. Si no, explica por qué
 * y ofrece volver al inicio (sin mensajes de error alarmantes).
 */
export function RouteGuard({ route, children }: { route: FeatureRoute; children: ReactNode }) {
  const { role } = useSession();
  const platform = usePlatform();
  if (isRouteAllowed(route, role, platform)) return <>{children}</>;

  const roleOk = !route.roles || route.roles.includes(role);
  return <UnavailablePage reason={roleOk ? 'platform' : 'role'} />;
}
