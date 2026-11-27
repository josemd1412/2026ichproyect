/**
 * Servicio de autenticación (RF-01, HU-01, RNF-07): valida el PIN o el QR del fotocheck, aplica el
 * bloqueo de 3 intentos y arma la sesión (perfil + sala asignada). La firma del JWT la hace la ruta
 * con `app.jwt`, para no acoplar este servicio a Fastify.
 *
 * Los mensajes siguen las pautas de Shneiderman: claros, sin culpar y sin la palabra "error".
 */
import type { AssignedRoom, Profile, User } from '@safemine/shared';
import type { PrismaClient } from '../../db/client';
import type { User as DbUser } from '../../db/generated/client';
import { verifyPin } from '../../db/pin';
import {
  getActiveUserWithProfile,
  resolveAssignedRoom,
  toApiProfile,
  toApiUser,
} from '../profile/service';
import { throttleKey, type LoginThrottle } from './login-throttle';

export interface Session {
  user: User;
  profile: Profile;
  sala: AssignedRoom | null;
}

/** Fallo de login con código HTTP, código de máquina y mensaje amable. */
export class AuthFailure extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    readonly userMessage: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(userMessage);
    this.name = 'AuthFailure';
  }
}

function intentos(n: number): string {
  return n === 1 ? 'Te queda 1 intento' : `Te quedan ${n} intentos`;
}

function lockedFailure(retryAfterMs: number, lockedUntil: number): AuthFailure {
  const segundos = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return new AuthFailure(
    429,
    'pin_en_pausa',
    `Por tu seguridad, pausamos el ingreso con PIN durante 1 minuto. Mientras tanto, puedes escanear el QR de tu fotocheck.`,
    {
      ofrecerQr: true,
      segundosRestantes: segundos,
      bloqueadoHasta: new Date(lockedUntil).toISOString(),
    },
  );
}

/** Arma la sesión de un usuario ya autenticado y lo une a su sala (RF-13). */
async function openSession(prisma: PrismaClient, dbUser: DbUser): Promise<Session> {
  const found = await getActiveUserWithProfile(prisma, dbUser.id);
  if (!found) throw inactiveFailure();
  const sala = await resolveAssignedRoom(prisma, found.user, found.profile);
  if (sala && sala.id !== found.user.roomId) {
    await prisma.user.update({ where: { id: found.user.id }, data: { roomId: sala.id } });
  }
  return { user: toApiUser(found.user), profile: toApiProfile(found.profile), sala };
}

function inactiveFailure(): AuthFailure {
  return new AuthFailure(
    403,
    'usuario_inactivo',
    'Tu usuario está desactivado. Consulta con tu supervisor o con soporte de TI.',
  );
}

/**
 * Login con código del fotocheck + PIN de 4 dígitos.
 * Un código inexistente cuenta como PIN incorrecto, para no revelar qué códigos existen.
 */
export async function loginWithPin(
  prisma: PrismaClient,
  throttle: LoginThrottle,
  input: { userId: string; pin: string },
): Promise<Session> {
  const key = throttleKey(input.userId);
  const status = throttle.status(key);
  if (status.locked) throw lockedFailure(status.retryAfterMs, status.lockedUntil);

  const user = await prisma.user.findUnique({ where: { codigo: key } });
  const valid = user ? await verifyPin(input.pin, user.pinHash) : false;

  if (!user || !valid) {
    const after = throttle.fail(key);
    if (after.locked) throw lockedFailure(after.retryAfterMs, after.lockedUntil);
    throw new AuthFailure(
      401,
      'pin_no_coincide',
      `El código o el PIN no coinciden. ${intentos(after.remaining)}; también puedes usar el QR de tu fotocheck.`,
      { intentosRestantes: after.remaining, ofrecerQr: true },
    );
  }

  if (!user.activo) throw inactiveFailure();
  throttle.reset(key);
  return openSession(prisma, user);
}

/** Login con el token del QR del fotocheck. Si el PIN estaba en pausa, la levanta. */
export async function loginWithQr(
  prisma: PrismaClient,
  throttle: LoginThrottle,
  input: { qrToken: string },
): Promise<Session> {
  const user = await prisma.user.findUnique({ where: { qrToken: input.qrToken } });
  if (!user) {
    throw new AuthFailure(
      401,
      'qr_no_reconocido',
      'No reconocimos este código QR. Acerca el fotocheck a la cámara e inténtalo otra vez, o ingresa con tu PIN.',
    );
  }
  if (!user.activo) throw inactiveFailure();
  throttle.reset(throttleKey(user.codigo));
  return openSession(prisma, user);
}
