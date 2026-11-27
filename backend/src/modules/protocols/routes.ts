/**
 * Rutas de lectura del catálogo de protocolos (BE5, RF-07). Cualquier usuario autenticado puede
 * leerlas: el operario ve el protocolo en P04 y el supervisor en S02. Las rutas de escritura
 * (CRUD de HSE, HU-20) son *Could* y las implementa OP1.
 */
import {
  ApiError,
  IdParams,
  ProtocolListQuery,
  ProtocolListResponse,
  ProtocolResponse,
} from '@safemine/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '../../db/client';
import { getProtocolById, listProtocols } from './service';

export interface ProtocolRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
}

const protocolRoutes: FastifyPluginAsyncZod<ProtocolRoutesOptions> = async (app, opts) => {
  const { prisma } = opts;

  app.get(
    '/protocols',
    {
      onRequest: [app.authenticate],
      schema: { querystring: ProtocolListQuery, response: { 200: ProtocolListResponse } },
    },
    async (request) => ({ protocols: await listProtocols(request.query, prisma) }),
  );

  app.get(
    '/protocols/:id',
    {
      onRequest: [app.authenticate],
      schema: { params: IdParams, response: { 200: ProtocolResponse, 404: ApiError } },
    },
    async (request, reply) => {
      const protocol = await getProtocolById(request.params.id, prisma);
      if (!protocol) {
        return reply
          .code(404)
          .send({ error: 'Not Found', mensaje: 'No se encontró el protocolo.' });
      }
      return { protocol };
    },
  );
};

export default protocolRoutes;
