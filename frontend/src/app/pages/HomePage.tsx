import { Link, Navigate } from 'react-router-dom';
import { useSessionStore } from '../../core/store';
import { usePlatform } from '../AppShell';
import { isRouteAllowed } from '../featureRoutes';
import type { RegisteredRoute } from '../featureRoutes';
import { ROLE_LABELS } from '../platform';
import type { Role } from '../platform';
import { CONSENT_PATH, LOGIN_PATH, useSession } from '../session';

/** Pantalla de inicio de cada rol (informe §10.2): P02, S01 y H01. */
export const ROLE_HOME: Record<Role, string> = {
  operario: '/operario',
  supervisor: '/supervisor',
  hse: '/hse',
};

/**
 * Raíz `/`: decide a dónde ir.
 * - Primer uso en este equipo → P00 (consentimiento).
 * - Sin sesión vigente → P01 (inicio de turno).
 * - Con sesión → el inicio del rol, si su feature ya lo registró; si no, un inicio temporal con
 *   las pantallas disponibles (mientras llegan FE3, FE4 y FE9).
 */
export function HomePage({ routes }: { routes: readonly RegisteredRoute[] }) {
  const { role, isAuthenticated, user } = useSession();
  const consentAccepted = useSessionStore((s) => s.consentAccepted);
  const platform = usePlatform();

  if (!consentAccepted) return <Navigate to={CONSENT_PATH} replace />;
  if (!isAuthenticated) return <Navigate to={LOGIN_PATH} replace />;

  const home = ROLE_HOME[role];
  if (routes.some((r) => r.path === home)) return <Navigate to={home} replace />;

  const available = routes.filter(
    (r) =>
      r.title &&
      r.path !== LOGIN_PATH &&
      r.path !== CONSENT_PATH &&
      isRouteAllowed(r, role, platform),
  );

  return (
    <section className="sm-page" aria-labelledby="titulo-inicio">
      <h1 id="titulo-inicio">SafeMine Hands-Free</h1>
      <p className="sm-page__lead">
        Hola{user ? ` ${user.nombre.split(' ')[0]}` : ''}. Perfil {ROLE_LABELS[role].toLowerCase()}{' '}
        · interfaz {platform === 'mobile' ? 'celular' : 'desktop'}. Tu pantalla de inicio llegará
        pronto; mientras tanto, estas son las pantallas disponibles.
      </p>

      <nav aria-label="Pantallas disponibles">
        <h2>Pantallas disponibles</h2>
        {available.length === 0 ? (
          <p className="sm-page__lead">Aún no hay pantallas registradas para este perfil.</p>
        ) : (
          <ul>
            {available.map((r) => (
              <li key={r.path}>
                <Link to={r.path}>{r.title}</Link>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </section>
  );
}
