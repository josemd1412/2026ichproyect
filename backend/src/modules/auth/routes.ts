/**
 * Módulo auth (BE1): `POST /api/auth/pin` y `POST /api/auth/qr` (RF-01, HU-01, RNF-07).
 *
 * Ambos devuelven un JWT `{ sub, role }` con expiración, el usuario, su perfil (HU-24, criterio 2:
 * las preferencias viajan con la sesión a cualquier dispositivo) y la sala asignada (RF-13).
 * Protecciones: *rate limit* por IP en `/auth/*` y pausa de 1 minuto del PIN tras 3 fallos.
 */
import { AuthPinRequest, AuthQrRequest, AuthResponse } from '@safemine/shared';
import type { FastifyReply } from 'fastify';
import { getPrisma } from '../../db/client';
import type { AppModule } from '../../plugins/modules';
import { createLoginThrottle } from './login-throttle';
import { AuthFailure, loginWithPin, loginWithQr, type Session } from './service';

/** Vigencia del JWT: un turno completo (12 h) para no cortar la sesión en campo. */
export const TOKEN_TTL = '12h';

/** *Rate limit* por IP para `/auth/*` (RNF-07). Holgado para un equipo compartido en el turno. */
export const AUTH_RATE_LIMIT = { max: 20, timeWindow: '1 minute' } as const;

const rateLimit = {
  ...AUTH_RATE_LIMIT,
  errorResponseBuilder: (_request: unknown, context: { after: string }) => ({
    statusCode: 429,
    error: 'demasiadas_solicitudes',
    mensaje: `Recibimos muchos intentos seguidos desde este equipo. Espera ${context.after} y vuelve a intentarlo.`,
  }),
};

const authModule: AppModule = async (app) => {
  // Un registro de fallos por instancia de la app (cada test arma la suya).
  const throttle = createLoginThrottle();

  function sendSession(session: Session) {
    const token = app.jwt.sign(
      { sub: session.user.id, role: session.user.rol },
      { expiresIn: TOKEN_TTL },
    );
    const { exp } = app.jwt.decode<{ exp: number }>(token) ?? { exp: 0 };
    return { token, expiraEn: new Date(exp * 1000).toISOString(), ...session };
  }

  function sendFailure(reply: FastifyReply, failure: AuthFailure) {
    if (failure.statusCode === 429 && typeof failure.details?.['segundosRestantes'] === 'number') {
      void reply.header('retry-after', String(failure.details['segundosRestantes']));
    }
    return reply.code(failure.statusCode).send({
      error: failure.code,
      mensaje: failure.userMessage,
      ...(failure.details ? { detalles: failure.details } : {}),
    });
  }

  app.post(
    '/auth/pin',
    {
      config: { rateLimit },
      schema: { body: AuthPinRequest, response: { 200: AuthResponse } },
    },
    async (request, reply) => {
      try {
        return sendSession(await loginWithPin(getPrisma(), throttle, request.body));
      } catch (failure) {
        if (failure instanceof AuthFailure) return sendFailure(reply, failure);
        throw failure;
      }
    },
  );

  app.post(
    '/auth/qr',
    {
      config: { rateLimit },
      schema: { body: AuthQrRequest, response: { 200: AuthResponse } },
    },
    async (request, reply) => {
      try {
        return sendSession(await loginWithQr(getPrisma(), throttle, request.body));
      } catch (failure) {
        if (failure instanceof AuthFailure) return sendFailure(reply, failure);
        throw failure;
      }
    },
  );
};

export default authModule;
