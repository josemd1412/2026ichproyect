import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { AssignedRoom, Profile, User } from '@safemine/shared';
import { useTheme } from '../design-system';
import { applyVoicePreferences, isSessionActive, toAppRole, useSessionStore } from '../core/store';
import type { Role } from './platform';

/**
 * Puente entre el *store* de sesión (`core/store`, FE2) y el router: rol, zona y turno para
 * elegir shell y rutas, aplicación de las preferencias del perfil (tema y voz, HU-24) y cierre
 * automático de la sesión cuando vence el token (la app vuelve a P01).
 */

/** Ruta de P01 (inicio de turno). */
export const LOGIN_PATH = '/ingreso';
/** Ruta de P00 (consentimiento del primer uso). */
export const CONSENT_PATH = '/bienvenida';

export interface SessionValue {
  /** Rol de la interfaz. Sin sesión vale `operario` (la interfaz celular, mobile-first). */
  role: Role;
  zone: string | null;
  shift: string | null;
  isAuthenticated: boolean;
  user: User | null;
  profile: Profile | null;
  sala: AssignedRoom | null;
}

/** Máximo retraso de `setTimeout` (≈ 24,8 días); los tokens duran un turno de 12 h. */
const MAX_TIMEOUT = 2_147_483_647;

/**
 * Debe ir dentro de `<ThemeProvider>`. Aplica el tema y la voz del perfil cada vez que cambia
 * (al iniciar sesión en cualquier equipo, HU-24 criterio 2) y vigila el vencimiento del token.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { setTheme } = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const token = useSessionStore((s) => s.token);
  const expiraEn = useSessionStore((s) => s.expiraEn);

  useEffect(() => {
    if (!profile) return;
    setTheme(profile.tema);
    applyVoicePreferences(profile);
  }, [profile, setTheme]);

  useEffect(() => {
    if (!token || !expiraEn) return;
    const expire = () => useSessionStore.getState().endSession('expired');
    const remaining = Date.parse(expiraEn) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) {
      expire();
      return;
    }
    const timer = setTimeout(expire, Math.min(remaining, MAX_TIMEOUT));
    // Al volver de segundo plano los temporizadores pueden haberse congelado.
    const onVisible = () => {
      if (!isSessionActive(useSessionStore.getState())) expire();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, expiraEn]);

  return <>{children}</>;
}

/** Sesión actual para la UI. */
export function useSession(): SessionValue {
  const token = useSessionStore((s) => s.token);
  const expiraEn = useSessionStore((s) => s.expiraEn);
  const user = useSessionStore((s) => s.user);
  const profile = useSessionStore((s) => s.profile);
  const sala = useSessionStore((s) => s.sala);
  const isAuthenticated = isSessionActive({ token, expiraEn });
  const active = isAuthenticated
    ? { user, profile, sala }
    : { user: null, profile: null, sala: null };
  return {
    role: active.user ? toAppRole(active.user.rol) : 'operario',
    zone: active.sala?.zonaNombre ?? null,
    shift: active.sala?.turnoNombre ?? null,
    isAuthenticated,
    ...active,
  };
}

/**
 * Protege una pantalla que exige sesión: sin token vigente, lleva a P01 (o a P00 si es el primer
 * uso en este equipo). Las features la usan alrededor de sus pantallas.
 */
export function RequireSession({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useSession();
  const consentAccepted = useSessionStore((s) => s.consentAccepted);
  const location = useLocation();
  if (!consentAccepted) return <Navigate to={CONSENT_PATH} replace />;
  if (!isAuthenticated)
    return <Navigate to={LOGIN_PATH} replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
