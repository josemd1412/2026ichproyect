import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  AssignedRoom,
  AuthResponse,
  Consents,
  Profile,
  ProfilePatchRequest,
  Role as ApiRole,
  User,
} from '@safemine/shared';
import type { Role } from '../../app/platform';

/**
 * *Store* de sesión (Zustand) persistido en `localStorage` (guía de voz §5, memoria de sesión).
 *
 * Guarda el token, su vencimiento, el usuario, el perfil (preferencias, HU-24) y la sala
 * asignada (RF-13). También recuerda en este equipo si ya se aceptó el consentimiento del primer
 * uso (P00) y los consentimientos elegidos antes de iniciar sesión, que se guardan en el perfil
 * en cuanto hay sesión.
 */

export const SESSION_STORAGE_KEY = 'safemine.session';

/** Por qué terminó la última sesión (P01 muestra un aviso amable si venció). */
export type SessionEndReason = 'expired' | 'logout';

export interface SessionData {
  token: string | null;
  /** Vencimiento del token (ISO 8601). */
  expiraEn: string | null;
  user: User | null;
  profile: Profile | null;
  sala: AssignedRoom | null;
  /** P00 aceptado en este equipo (solo se muestra en el primer uso). */
  consentAccepted: boolean;
  /** Consentimientos elegidos en P00 que aún no se guardaron en el perfil. */
  pendingConsents: Consents | null;
  /** Último código de fotocheck usado en este equipo (para no escribirlo cada turno). */
  lastUserCode: string | null;
  endedReason: SessionEndReason | null;
}

export interface SessionActions {
  startSession(auth: AuthResponse): void;
  setProfile(profile: Profile): void;
  /** Aplica un cambio de preferencias en el perfil local (antes de confirmarlo el servidor). */
  mergePreferences(patch: ProfilePatchRequest): void;
  acceptConsents(consents: Consents): void;
  clearPendingConsents(): void;
  setLastUserCode(code: string): void;
  endSession(reason: SessionEndReason): void;
}

export type SessionState = SessionData & SessionActions;

const EMPTY_SESSION: Pick<SessionData, 'token' | 'expiraEn' | 'user' | 'profile' | 'sala'> = {
  token: null,
  expiraEn: null,
  user: null,
  profile: null,
  sala: null,
};

const INITIAL_DATA: SessionData = {
  ...EMPTY_SESSION,
  consentAccepted: false,
  pendingConsents: null,
  lastUserCode: null,
  endedReason: null,
};

/** Une un PATCH parcial con el perfil actual (los consentimientos se combinan uno a uno). */
export function applyProfilePatch(profile: Profile, patch: ProfilePatchRequest): Profile {
  const { consentimientos, borrarEmociones, ...rest } = patch;
  const defined = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined),
  ) as Partial<Profile>;
  return {
    ...profile,
    ...defined,
    consentimientos: { ...profile.consentimientos, ...(consentimientos ?? {}) },
    emociones: borrarEmociones ? [] : profile.emociones,
  };
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      ...INITIAL_DATA,
      startSession: (auth) =>
        set({
          token: auth.token,
          expiraEn: auth.expiraEn,
          user: auth.user,
          profile: auth.profile,
          sala: auth.sala,
          endedReason: null,
        }),
      setProfile: (profile) => set({ profile }),
      mergePreferences: (patch) =>
        set((state) => (state.profile ? { profile: applyProfilePatch(state.profile, patch) } : {})),
      acceptConsents: (consents) => set({ consentAccepted: true, pendingConsents: consents }),
      clearPendingConsents: () => set({ pendingConsents: null }),
      setLastUserCode: (code) => set({ lastUserCode: code }),
      endSession: (reason) => set({ ...EMPTY_SESSION, endedReason: reason }),
    }),
    {
      name: SESSION_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state): Omit<SessionData, 'endedReason'> => ({
        token: state.token,
        expiraEn: state.expiraEn,
        user: state.user,
        profile: state.profile,
        sala: state.sala,
        consentAccepted: state.consentAccepted,
        pendingConsents: state.pendingConsents,
        lastUserCode: state.lastUserCode,
      }),
    },
  ),
);

/** ¿Hay una sesión con token vigente? */
export function isSessionActive(
  state: Pick<SessionData, 'token' | 'expiraEn'>,
  now: number = Date.now(),
): boolean {
  if (!state.token || !state.expiraEn) return false;
  const expiresAt = Date.parse(state.expiraEn);
  return Number.isFinite(expiresAt) && expiresAt > now;
}

/** Token vigente o `null` (para el cliente HTTP y la telemetría). */
export function getAuthToken(): string | null {
  const state = useSessionStore.getState();
  return isSessionActive(state) ? state.token : null;
}

/**
 * Rol de la interfaz a partir del rol de la API. La brigada usa por ahora la interfaz de
 * supervisión en el celular (recibe emergencias) y el administrador de TI, la de HSE.
 */
export function toAppRole(role: ApiRole): Role {
  switch (role) {
    case 'operario':
      return 'operario';
    case 'supervisor':
    case 'brigada':
      return 'supervisor';
    case 'hse':
    case 'admin':
      return 'hse';
  }
}

/** Vuelve el *store* a su estado inicial (tests y "olvidar este equipo"). */
export function resetSessionStore(): void {
  useSessionStore.setState({ ...INITIAL_DATA });
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Sin almacenamiento disponible: no hay nada que borrar.
  }
}
