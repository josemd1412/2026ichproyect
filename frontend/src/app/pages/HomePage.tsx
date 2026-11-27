import { Link } from 'react-router-dom';
import { Button, StatusShape, THEME_LABELS, THEME_NAMES, useTheme } from '../../design-system';
import { usePlatform } from '../AppShell';
import { isRouteAllowed } from '../featureRoutes';
import type { RegisteredRoute } from '../featureRoutes';
import { ROLES, ROLE_LABELS } from '../platform';
import { useSession } from '../session';

/**
 * Inicio temporal (B5). Sirve para revisar shells, temas y rutas registradas mientras llegan
 * las pantallas reales: FE2 la reemplazará por el inicio de turno (P01) y la pantalla principal.
 */
export function HomePage({ routes }: { routes: readonly RegisteredRoute[] }) {
  const { role, setRole } = useSession();
  const platform = usePlatform();
  const { theme, setTheme } = useTheme();
  const available = routes.filter((r) => isRouteAllowed(r, role, platform));

  return (
    <section className="sm-page" aria-labelledby="titulo-inicio">
      <h1 id="titulo-inicio">SafeMine Hands-Free</h1>
      <p className="sm-page__lead">
        Inicio temporal. Interfaz {platform === 'mobile' ? 'celular' : 'desktop'} · perfil{' '}
        {ROLE_LABELS[role].toLowerCase()}.
      </p>

      <fieldset>
        <legend>Perfil de prueba</legend>
        <div className="sm-page__actions">
          {ROLES.map((r) => (
            <Button
              key={r}
              variant={r === role ? 'primary' : 'secondary'}
              aria-pressed={r === role}
              onClick={() => setRole(r)}
            >
              {ROLE_LABELS[r]}
            </Button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Tema</legend>
        <div className="sm-page__actions">
          {THEME_NAMES.map((t) => (
            <Button
              key={t}
              variant={t === theme ? 'primary' : 'secondary'}
              aria-pressed={t === theme}
              onClick={() => setTheme(t)}
            >
              {THEME_LABELS[t]}
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="sm-page__actions" aria-label="Estados del semáforo">
        <StatusShape status="controlado" />
        <StatusShape status="precaucion" />
        <StatusShape status="peligro" />
      </div>

      <nav aria-label="Pantallas disponibles">
        <h2>Pantallas disponibles</h2>
        {available.length === 0 ? (
          <p className="sm-page__lead">Aún no hay pantallas registradas para este perfil.</p>
        ) : (
          <ul>
            {available.map((r) => (
              <li key={r.path}>
                <Link to={r.path}>{r.title ?? r.path}</Link>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </section>
  );
}
