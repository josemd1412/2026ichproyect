import type { FeatureRoute } from '../../app/featureRoutes';
import { CONSENT_PATH, LOGIN_PATH, RequireSession } from '../../app/session';
import { ConsentScreen } from './P00Consent';
import { LoginScreen } from './P01Login';
import { ProfileScreen } from './P09Profile';
import { MainScreen } from './P02Main';
import { SemaphoreScreen } from './P04Semaphore';
import { ClarifyScreen } from './P04bClarify';
import { SentScreen } from './P05Sent';
import { EmergencyScreen } from './P06Emergency';
import { MyReportsScreen } from './P07MyReports';
import { HelpScreen } from './P08Help';
import { OperatorSession } from './OperatorSession';
import { EXTERNAL_PATHS, REPORT_PATHS } from './useFlowRoute';

/**
 * Rutas de la feature operario. FE2 registra P00, P01 y P09; FE3, FE5 y FE7 agregan aquí las
 * suyas (P02–P08), envolviendo con `<RequireSession>` las que exigen sesión. Las pantallas solo
 * del operario usan `<OperatorSession>` (FE7): sesión + tiempo real (acuses y reconocimientos).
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
  // FE3: reporte por voz (P02 con P03, P04, P04b, P05). Solo operario, interfaz celular.
  {
    path: REPORT_PATHS.main,
    title: 'Mantén para hablar',
    element: (
      <OperatorSession>
        <MainScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
  },
  {
    path: REPORT_PATHS.semaphore,
    element: (
      <OperatorSession>
        <SemaphoreScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
    fullScreen: true,
  },
  {
    path: REPORT_PATHS.clarify,
    element: (
      <OperatorSession>
        <ClarifyScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
  },
  {
    path: REPORT_PATHS.sent,
    element: (
      <OperatorSession>
        <SentScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
  },
  // FE5: P06 Emergencia (pantalla completa, sin menú) y P07 Mis reportes. Operario, celular.
  {
    path: EXTERNAL_PATHS.emergency,
    element: (
      <OperatorSession>
        <EmergencyScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
    fullScreen: true,
  },
  {
    path: EXTERNAL_PATHS.myReports,
    title: 'Mis reportes',
    element: (
      <OperatorSession>
        <MyReportsScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
  },
  // FE7: P08 Ayuda contextual (3 ejemplos según la pantalla de origen y tarjetas de riesgo).
  {
    path: EXTERNAL_PATHS.help,
    title: 'Ayuda',
    element: (
      <OperatorSession>
        <HelpScreen />
      </OperatorSession>
    ),
    roles: ['operario'],
    platforms: ['mobile'],
  },
];
