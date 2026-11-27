/**
 * Módulo profile (BE1): `GET /api/me/profile` y `PATCH /api/me/profile` (RF-02, HU-24, RNF-09).
 *
 * Preferencias de voz (velocidad 0.8–1.3, volumen), modo silencio, tema (oscuro, claro, sol),
 * anónimo por defecto, adaptar emoción y consentimientos granulares (voz, emociones, vocabulario).
 * Requiere JWT; cada usuario solo ve y edita su propio perfil (`sub` del token).
 */
import { ProfilePatchRequest, ProfileResponse } from '@safemine/shared';
import type { FastifyReply } from 'fastify';
import { getPrisma } from '../../db/client';
import type { AppModule } from '../../plugins/modules';
import {
  getActiveUserWithProfile,
  ProfileServiceError,
  toApiProfile,
  toApiUser,
  updateProfile,
} from './service';

function sendMissingUser(reply: FastifyReply) {
  return reply.code(401).send({
    error: 'sesion_no_valida',
    mensaje: 'Tu sesión ya no es válida. Vuelve a ingresar con tu PIN o tu QR.',
  });
}

// Sin esquema de respuesta para 4xx: los 400 de validación de Fastify tienen otra forma.
function sendServiceError(reply: FastifyReply, failure: ProfileServiceError) {
  return reply.code(failure.statusCode).send({ error: failure.code, mensaje: failure.userMessage });
}

const profileModule: AppModule = async (app) => {
  app.get(
    '/me/profile',
    { onRequest: [app.authenticate], schema: { response: { 200: ProfileResponse } } },
    async (request, reply) => {
      const found = await getActiveUserWithProfile(getPrisma(), request.user.sub);
      if (!found) return sendMissingUser(reply);
      return { user: toApiUser(found.user), profile: toApiProfile(found.profile) };
    },
  );

  app.patch(
    '/me/profile',
    {
      onRequest: [app.authenticate],
      schema: { body: ProfilePatchRequest, response: { 200: ProfileResponse } },
    },
    async (request, reply) => {
      const prisma = getPrisma();
      const found = await getActiveUserWithProfile(prisma, request.user.sub);
      if (!found) return sendMissingUser(reply);
      try {
        const profile = await updateProfile(prisma, found.user.id, request.body);
        return { user: toApiUser(found.user), profile: toApiProfile(profile) };
      } catch (failure) {
        if (failure instanceof ProfileServiceError) {
          return sendServiceError(reply, failure);
        }
        throw failure;
      }
    },
  );
};

export default profileModule;
