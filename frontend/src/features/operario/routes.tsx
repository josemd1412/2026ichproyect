import type { FeatureRoute } from '../../app/featureRoutes';
import { CONSENT_PATH, LOGIN_PATH, RequireSession } from '../../app/session';
import { ConsentScreen } from './P00Consent';
import { LoginScreen } from './P01Login';
import { ProfileScreen } from './P09Profile';

/**
 * Rutas de la feature operario. FE2 registra P00, P01 y P09; FE3, FE5 y FE7 agregan aquí las
 * suyas (P02–P08), envolviendo con `<RequireSession>` las que exigen sesión.
 */
export const routes: FeatureRoute[] = [
  // P00: primer uso. Sin `title`: no aparece en los menús.
  { path: CONSENT_PATH, element: <ConsentScreen /> },
  // P01: para todos los roles, en ambas interfaces (📱 💻).
  { path: LOGIN_PATH, element: <LoginScreen /> },
  // P09: el informe la ubica en el operario 📱; supervisor y HSE también ajustan voz y tema.
  {
    path: '/perfil',
    title: 'Mi perfil',
    element: (
      <RequireSession>
        <ProfileScreen />
      </RequireSession>
    ),
  },
];
