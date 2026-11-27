/**
 * Rutas de reconocimiento (BE10; HU-13, HU-18, RF-18, CU-08):
 *
 *   POST /api/reports/:id/recognize    supervisor, hse   botón "Reconocer" (idempotente)
 *   GET  /api/me/recognitions          con sesión        racha, insignias y reconocimientos (P09)
 *   GET  /api/me/shift-summary         con sesión        resumen reflexivo del turno
 *   GET  /api/users/:id/recognitions   supervisor, hse   insignias de un operario (S03, HU-18 c. 2)
 *
 * Integración con `POST /api/reports/:id/confirm` (BE7) sin editar `reports/`:
 * - Listener `confirmado` del bus: calcula el agradecimiento, la racha y las insignias.
 * - Hook `preSerialization` de la ruta de confirm: espera ese cálculo y reemplaza el
 *   `reconocimiento` neutro de la respuesta por el enriquecido. En una repetición de confirm
 *   (reporte ya enviado) devuelve el mismo mensaje guardado, sin crear nada.
 * - Listener `transicion` → CERRADO: evalúa la insignia "Guardián de la zona N".
 *
 * El plugin no crea contexto encapsulado (`skip-override`, como BE9) para que el hook alcance a las
 * rutas de `reports`, que se registran después (orden alfabético: `recognition` < `reports`).
 * Los errores de los listeners y del hook se registran y nunca rompen la petición de confirm.
 */
import {
  ApiError,
  apiContract,
  IdParams,
  RecognitionsResponse,
  RecognizeResponse,
  ShiftSummaryResponse,
  type ConfirmResponse,
} from '@safemine/shared';
import type { FastifyReply } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { getPrisma, type PrismaClient } from '../../db/client';
import { onReportEvent } from '../reports';
import { RecognitionError, RecognitionService } from './service';

export interface RecognitionRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
  now?: () => Date;
  /** Azar para elegir la variante del mensaje (tests). */
  random?: () => number;
  /** Se llama con el servicio ya montado (tests). */
  onReady?: (service: RecognitionService) => void;
}

const CONFIRM_URL = '/api/reports/:id/confirm';
const errors = { 404: ApiError, 409: ApiError } as const;
/** Fastify entrega `null` cuando el POST llega sin body. */
const RecognizeBody = apiContract.recognizeReport.body.nullable();

function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof RecognitionError) {
    return reply.code(error.statusCode).send({ error: error.code, mensaje: error.userMessage });
  }
  throw error;
}

const recognitionRoutes: FastifyPluginAsyncZod<RecognitionRoutesOptions> = async (app, opts) => {
  const service = new RecognitionService({
    prisma: opts.prisma ?? getPrisma(),
    now: opts.now,
    random: opts.random,
    log: app.log,
  });
  opts.onReady?.(service);

  const offConfirmed = onReportEvent('confirmado', async (event) => {
    await service.buildRecognition(event.row.autorId, event.reportId);
  });
  const offTransition = onReportEvent('transicion', async (event) => {
    if (event.aEstado !== 'CERRADO') return;
    await service.evaluateBadges(event.row.autorId, event.reportId);
  });
  app.addHook('onClose', async () => {
    offConfirmed();
    offTransition();
  });

  // Enriquece la respuesta de confirm (HU-13, criterio 1).
  app.addHook('preSerialization', async (request, reply, payload) => {
    if (request.method !== 'POST' || request.routeOptions.url !== CONFIRM_URL) return payload;
    if (reply.statusCode !== 200) return payload;
    const body = payload as ConfirmResponse | null;
    const userId = (request.user as { sub?: string } | undefined)?.sub;
    if (!userId || !body?.report?.id || !body.reconocimiento) return payload;
    try {
      const reconocimiento = await service.buildRecognition(userId, body.report.id);
      return { ...body, reconocimiento };
    } catch (err) {
      request.log.error({ err }, 'No se pudo calcular el reconocimiento; se envía el neutro.');
      return payload;
    }
  });

  app.post(
    '/reports/:id/recognize',
    {
      onRequest: [app.requireRole('supervisor', 'hse')],
      schema: {
        params: IdParams,
        body: RecognizeBody,
        response: { 200: RecognizeResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        const { recognition, repetido } = await service.recognize(
          request.user.sub,
          request.params.id,
          request.body?.mensaje,
        );
        if (repetido) reply.header('x-idempotent-replay', 'true');
        return { recognition };
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.get(
    '/me/recognitions',
    {
      onRequest: [app.authenticate],
      schema: { response: { 200: RecognitionsResponse, ...errors } },
    },
    async (request, reply) => {
      try {
        return await service.listForUser(request.user.sub);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.get(
    '/me/shift-summary',
    { onRequest: [app.authenticate], schema: { response: { 200: ShiftSummaryResponse } } },
    async (request) => service.shiftSummary(request.user.sub),
  );

  app.get(
    '/users/:id/recognitions',
    {
      onRequest: [app.requireRole('supervisor', 'hse')],
      schema: { params: IdParams, response: { 200: RecognitionsResponse, ...errors } },
    },
    async (request, reply) => {
      try {
        return await service.listForUser(request.params.id);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
};

// Sin encapsulación (equivalente a `fastify-plugin`), para que el hook llegue a las rutas de `reports`.
(recognitionRoutes as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;

export default recognitionRoutes;
