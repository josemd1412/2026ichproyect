import type { AuthResponse, Profile, Role as ApiRole } from '@safemine/shared';
import { resetSessionStore, useSessionStore } from './sessionStore';

/**
 * Datos y utilidades de sesión para tests (no se usan en la app). Los valores imitan las
 * respuestas del backend (BE1) para los usuarios demo.
 */

export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    userId: 'u-op001',
    ttsRate: 1,
    ttsVolume: 1,
    tema: 'oscuro',
    modoSilencio: false,
    adaptarEmocion: true,
    anonimoPorDefecto: false,
    zonaHabitualId: 'z3',
    turnoId: 't-dia',
    consentimientos: { voz: false, emociones: false, vocabulario: false },
    palabrasPorMinuto: null,
    racha: 0,
    insignias: [],
    emociones: [],
    ...overrides,
  };
}

const NAMES: Record<ApiRole, string> = {
  operario: 'Juan Quispe',
  supervisor: 'Rosa Huamán',
  hse: 'Carlos Mendoza',
  brigada: 'Miguel Ccori',
  admin: 'Lucía Torres',
};

export function makeAuthResponse(
  role: ApiRole = 'operario',
  overrides: Partial<AuthResponse> = {},
): AuthResponse {
  const id = `u-${role}`;
  return {
    token: `token-${role}`,
    expiraEn: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    user: { id, nombre: NAMES[role], rol: role, areaId: 'a1' },
    profile: makeProfile({ userId: id }),
    sala: {
      id: 'room-z3-dia',
      slug: 'zona-3-dia',
      zonaId: 'z3',
      zonaNombre: 'Zona 3',
      turnoId: 't-dia',
      turnoNombre: 'día',
    },
    ...overrides,
  };
}

/** Deja el *store* con el P00 aceptado y, si se indica un rol, con una sesión vigente. */
export function seedSession(role?: ApiRole, overrides: Partial<AuthResponse> = {}): void {
  resetSessionStore();
  useSessionStore.setState({ consentAccepted: true });
  if (role) useSessionStore.getState().startSession(makeAuthResponse(role, overrides));
}
