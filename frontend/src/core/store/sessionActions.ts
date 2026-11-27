import type { AuthResponse, Consents, Profile, ProfilePatchRequest } from '@safemine/shared';
import { api } from '../api';
import { createTelemetryClient } from '../telemetry';
import type { TelemetryClient } from '../telemetry';
import { getSpeechOutput } from '../voice';
import { getAuthToken, useSessionStore } from './sessionStore';

/**
 * Acciones de sesión que hablan con el backend: inicio de turno (PIN o QR), guardado de
 * preferencias (P09) y consentimientos (P00), y cierre de sesión.
 */

let telemetry: TelemetryClient | null = null;

/** Cliente de telemetría conectado al token del *store* (se crea al iniciar sesión). */
export function getSessionTelemetry(): TelemetryClient {
  telemetry ??= createTelemetryClient({ getAuthToken });
  return telemetry;
}

/** Aplica velocidad, volumen y modo silencio del perfil a la voz compartida (HU-24). */
export function applyVoicePreferences(
  profile: Pick<Profile, 'ttsRate' | 'ttsVolume' | 'modoSilencio'>,
): void {
  const speech = getSpeechOutput();
  speech.setRate(profile.ttsRate);
  speech.setVolume(profile.ttsVolume);
  speech.setSilent(profile.modoSilencio);
}

async function completeLogin(auth: AuthResponse, userCode?: string): Promise<AuthResponse> {
  const store = useSessionStore.getState();
  store.startSession(auth);
  if (userCode) store.setLastUserCode(userCode);
  applyVoicePreferences(auth.profile);
  getSessionTelemetry();

  // Consentimientos elegidos en P00 antes de tener sesión: se guardan ahora en el perfil.
  const pending = useSessionStore.getState().pendingConsents;
  if (pending) {
    try {
      const { profile } = await api.call('patchProfile', { body: { consentimientos: pending } });
      useSessionStore.getState().setProfile(profile);
      useSessionStore.getState().clearPendingConsents();
      return { ...auth, profile };
    } catch {
      // Se reintenta en el próximo inicio de turno; la sesión sigue abierta.
    }
  }
  return auth;
}

/** Inicio de turno con código de fotocheck y PIN (RF-01). Lanza `ApiRequestError` si falla. */
export async function loginWithPin(userCode: string, pin: string): Promise<AuthResponse> {
  const code = userCode.trim().toUpperCase();
  const auth = await api.call('authPin', { body: { userId: code, pin } });
  return completeLogin(auth, code);
}

/** Inicio de turno con el QR del fotocheck (RF-01). */
export async function loginWithQr(qrToken: string): Promise<AuthResponse> {
  const auth = await api.call('authQr', { body: { qrToken: qrToken.trim() } });
  return completeLogin(auth);
}

/**
 * Cambia preferencias (P09): se aplican al instante en el perfil local (tema y voz) y luego se
 * guardan con `PATCH /api/me/profile`. Si el servidor no responde, el cambio queda en este equipo
 * y la promesa se rechaza con un `ApiRequestError` amable.
 */
export async function savePreferences(patch: ProfilePatchRequest): Promise<Profile> {
  const store = useSessionStore.getState();
  store.mergePreferences(patch);
  const current = useSessionStore.getState().profile;
  if (current) applyVoicePreferences(current);
  const { profile } = await api.call('patchProfile', { body: patch });
  useSessionStore.getState().setProfile(profile);
  return profile;
}

/**
 * Acepta el consentimiento del primer uso (P00). Sin sesión, los permisos quedan pendientes y se
 * guardan en el perfil al iniciar el turno; con sesión, se guardan de inmediato.
 */
export async function acceptConsents(consents: Consents): Promise<void> {
  const store = useSessionStore.getState();
  store.acceptConsents(consents);
  if (getAuthToken()) {
    await savePreferences({ consentimientos: consents });
    useSessionStore.getState().clearPendingConsents();
  }
}

/** Cierra la sesión (P09). La voz se detiene y la app vuelve a P01. */
export function logout(): void {
  getSpeechOutput().cancel();
  useSessionStore.getState().endSession('logout');
}
