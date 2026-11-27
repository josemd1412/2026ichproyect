/**
 * Autenticación con JWT (RNF-07): registra `@fastify/jwt` y los decoradores
 * `authenticate` (401 si falta el token o no es válido) y `requireRole(...roles)` (401 / 403).
 *
 * Uso en un módulo:
 *   app.get('/ruta', { onRequest: [app.authenticate] }, handler);
 *   app.post('/ruta', { onRequest: [app.requireRole('supervisor', 'hse')] }, handler);
 */
import fastifyJwt from '@fastify/jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * Roles del sistema. Tipo local mínimo: BE1 puede reemplazarlo por el enum de `@safemine/shared` (B2).
 * `admin` es el rol técnico del administrador de TI (HU-21, CU-11), no un stakeholder.
 */
export const ROLES = ['operario', 'supervisor', 'hse', 'brigada', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Contenido del JWT. `sub` es el id del usuario. */
export interface AuthTokenPayload {
  sub: string;
  role: Role;
}

export type AuthHook = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthTokenPayload;
    user: AuthTokenPayload;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Hook `onRequest`: exige un JWT válido en `Authorization: Bearer <token>`. */
    authenticate: AuthHook;
    /** Fábrica de hook `onRequest`: exige un JWT válido y uno de los roles indicados. */
    requireRole: (...roles: Role[]) => AuthHook;
  }
}

function sendUnauthorized(reply: FastifyReply) {
  return reply.code(401).send({
    statusCode: 401,
    error: 'Unauthorized',
    message: 'No autorizado: falta el token o no es válido.',
  });
}

function sendForbidden(reply: FastifyReply) {
  return reply.code(403).send({
    statusCode: 403,
    error: 'Forbidden',
    message: 'Acceso denegado: tu rol no tiene permiso para esta acción.',
  });
}

/** Registra JWT y los decoradores de autenticación en la instancia raíz. */
export async function registerAuth(app: FastifyInstance, secret: string): Promise<void> {
  await app.register(fastifyJwt, { secret });

  const authenticate: AuthHook = async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      await sendUnauthorized(reply);
    }
  };

  app.decorate('authenticate', authenticate);

  app.decorate('requireRole', (...roles: Role[]): AuthHook => {
    return async (request, reply) => {
      try {
        await request.jwtVerify();
      } catch {
        await sendUnauthorized(reply);
        return;
      }
      if (!roles.includes(request.user.role)) {
        await sendForbidden(reply);
      }
    };
  });
}
