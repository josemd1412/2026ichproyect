/**
 * Rutas de telemetría conversacional (BE13; D14, HU-26, RNF-19, RNF-20):
 *
 *   POST /api/telemetry           cualquier usuario autenticado; `{ eventos: [...] }` o un evento suelto → 202
 *   GET  /api/telemetry/summary   HSE y admin; `?from=YYYY-MM-DD&to=YYYY-MM-DD` (UTC, inclusivas)
 *
 * Además, el plugin se suscribe al evento `creado` de los reportes y registra la telemetría del
 * triage (latencia del LLM y de la lógica, fallos, reintentos y confianza).
 */
import {
  ApiError,
  TelemetryEventInput,
  TelemetryRequest,
  TelemetryResponse,
  TelemetrySummaryQuery,
} from '@safemine/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { PrismaClient } from '../../db/client';
import { onReportEvent } from '../reports/events';
import {
  getTelemetrySummary,
  recordTelemetryBatch,
  recordTriageTelemetry,
  TelemetryValidationError,
} from './service';
import { TelemetrySummary } from './summary';

/** *Rate limit* por IP (solo en memoria, no se guarda) de `POST /telemetry`: el cliente agrupa eventos cada ~1 s. */
export const TELEMETRY_RATE_LIMIT = { max: 120, timeWindow: '1 minute' } as const;
/** Tope del cuerpo: 100 eventos (máximo del lote en el contrato) con margen para `werMuestra`. */
export const TELEMETRY_BODY_LIMIT = 256 * 1024;

/** Lote del contrato o, por comodidad, un evento suelto. */
export const TelemetryBody = z.union([TelemetryRequest, TelemetryEventInput]);

export interface TelemetryRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
  /** Suscribirse al evento `creado` de los reportes (por defecto, sí). */
  listenReports?: boolean;
}

const rateLimit = {
  ...TELEMETRY_RATE_LIMIT,
  errorResponseBuilder: (_request: unknown, context: { after: string }) => ({
    statusCode: 429,
    error: 'demasiadas_solicitudes',
    mensaje: `Demasiados envíos de telemetría seguidos. Espera ${context.after}.`,
  }),
};

const telemetryRoutes: FastifyPluginAsyncZod<TelemetryRoutesOptions> = async (app, opts) => {
  const { prisma } = opts;

  if (opts.listenReports !== false) {
    const off = onReportEvent('creado', (e) =>
      recordTriageTelemetry(
        { reportId: e.reportId, en: e.en, telemetria: e.telemetria, resultado: e.triage.resultado },
        { prisma },
      ),
    );
    app.addHook('onClose', async () => off());
  }

  app.post(
    '/telemetry',
    {
      onRequest: [app.authenticate],
      bodyLimit: TELEMETRY_BODY_LIMIT,
      config: { rateLimit },
      // La validación se resuelve aquí para responder en español sin repetir el contenido recibido.
      attachValidation: true,
      schema: { body: TelemetryBody, response: { 202: TelemetryResponse, 400: ApiError } },
    },
    async (request, reply) => {
      if (request.validationError) {
        return reply.code(400).send({
          error: 'telemetria_invalida',
          mensaje:
            'Los eventos no cumplen el formato de telemetría: solo se aceptan campos anónimos y lotes de 1 a 100 eventos.',
        });
      }
      // Nunca se usa `request.user` ni `request.ip` para el registro: el evento es anónimo.
      const eventos = 'eventos' in request.body ? request.body.eventos : [request.body];
      try {
        const aceptados = await recordTelemetryBatch(eventos, { prisma });
        return reply.code(202).send({ aceptados });
      } catch (error) {
        if (error instanceof TelemetryValidationError) {
          return reply.code(400).send({
            error: 'telemetria_invalida',
            mensaje: error.userMessage,
            detalles: { indice: error.indice },
          });
        }
        throw error;
      }
    },
  );

  app.get(
    '/telemetry/summary',
    {
      onRequest: [app.requireRole('hse', 'admin')],
      attachValidation: true,
      schema: {
        querystring: TelemetrySummaryQuery,
        response: { 200: TelemetrySummary, 400: ApiError },
      },
    },
    async (request, reply) => {
      if (request.validationError) {
        return reply.code(400).send({
          error: 'periodo_invalido',
          mensaje: 'Usa fechas con el formato AAAA-MM-DD en "from" y "to".',
        });
      }
      const { from, to } = request.query;
      if (from && to && from > to) {
        return reply.code(400).send({
          error: 'periodo_invalido',
          mensaje: 'La fecha "from" debe ser anterior o igual a "to".',
        });
      }
      return getTelemetrySummary({ from, to }, { prisma });
    },
  );
};

export default telemetryRoutes;
