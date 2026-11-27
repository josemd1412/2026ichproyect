/**
 * `GET /api/zones?areaId=…` (FE5): zonas y turnos del área, para cualquier usuario autenticado.
 */
import { apiContract as C } from '@safemine/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '../../db/client';
import { getZoneCatalog } from './service';

export interface ZoneRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
}

const zoneRoutes: FastifyPluginAsyncZod<ZoneRoutesOptions> = async (app, opts) => {
  app.get(
    '/zones',
    {
      onRequest: [app.authenticate],
      schema: { querystring: C.listZones.query, response: { 200: C.listZones.response } },
    },
    async (request) => getZoneCatalog({ id: request.user.sub }, request.query.areaId, opts.prisma),
  );
};

export default zoneRoutes;
