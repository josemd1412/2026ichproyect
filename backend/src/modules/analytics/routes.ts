/**
 * Rutas de analítica HSE (BE11, RF-24, HU-19, CU-09):
 *
 *   GET /api/analytics?from&to&zonaId&turnoId             indicadores de H01 (JSON)
 *   GET /api/analytics/export.csv?from&to&zonaId&turnoId  reportes del rango con eventos y acciones
 *
 * Acceso: HSE y admin. Sin `from`/`to` se usan los últimos 30 días (hora de Perú).
 */
import {
  AnalyticsQuery,
  AnalyticsResponse,
  ApiError,
  CsvResponse,
  Id,
  type Role,
} from '@safemine/shared';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { PrismaClient } from '../../db/client';
import { buildReportsCsv, csvFileName } from './csv';
import { PeriodError, resolvePeriod } from './period';
import { computeAnalytics, loadReports } from './service';

export interface AnalyticsRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
  /** Reloj (tests): define "hoy" cuando la consulta no trae `to`. */
  now?: () => Date;
}

/** Roles con acceso a la analítica. */
export const ANALYTICS_ROLES: readonly Role[] = ['hse', 'admin'];

/**
 * Query aceptada: la del contrato con `from`/`to` opcionales (por defecto, últimos 30 días) y el
 * filtro adicional por turno. Una llamada que cumple el contrato también cumple este esquema.
 */
export const AnalyticsQueryInput = AnalyticsQuery.partial({ from: true, to: true }).extend({
  turnoId: Id.optional(),
});

/**
 * Respuesta 400: rango inválido (`ApiError`) o query mal formada (error de validación de Fastify,
 * con `statusCode`, `error` y `message`).
 */
const BadRequest = z.union([
  ApiError,
  z.object({
    statusCode: z.number(),
    error: z.string(),
    message: z.string(),
    code: z.string().optional(),
  }),
]);

const badRange = (error: PeriodError): ApiError => ({
  error: 'Bad Request',
  mensaje: error.message,
});

const analyticsRoutes: FastifyPluginAsyncZod<AnalyticsRoutesOptions> = async (app, opts) => {
  const { prisma } = opts;
  const now = opts.now ?? (() => new Date());

  app.get(
    '/analytics',
    {
      onRequest: [app.requireRole(...ANALYTICS_ROLES)],
      schema: {
        querystring: AnalyticsQueryInput,
        response: { 200: AnalyticsResponse, 400: BadRequest },
      },
    },
    async (request, reply) => {
      let period;
      try {
        period = resolvePeriod(request.query, now());
      } catch (error) {
        if (!(error instanceof PeriodError)) throw error;
        return reply.code(400).send(badRange(error));
      }
      const reports = await loadReports(period, request.query, prisma);
      return computeAnalytics(period, reports);
    },
  );

  app.get(
    '/analytics/export.csv',
    {
      onRequest: [app.requireRole(...ANALYTICS_ROLES)],
      // El CSV es un string con `text/csv`: Fastify lo envía tal cual, sin serializarlo como JSON.
      schema: {
        querystring: AnalyticsQueryInput,
        response: { 200: CsvResponse, 400: BadRequest },
      },
    },
    async (request, reply) => {
      let period;
      try {
        period = resolvePeriod(request.query, now());
      } catch (error) {
        if (!(error instanceof PeriodError)) throw error;
        return reply.code(400).send(badRange(error));
      }
      const reports = await loadReports(period, request.query, prisma);
      const csv = buildReportsCsv(reports, request.user.role);
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="${csvFileName(period)}"`)
        .header('cache-control', 'no-store')
        .send(csv);
    },
  );
};

export default analyticsRoutes;
