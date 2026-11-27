/**
 * Rutas del operario para reportes (BE7; arquitectura §6 y §8):
 *
 *   POST  /api/reports/draft         texto → triage → borrador (idempotente por `clientId`)
 *   PATCH /api/reports/:id           corrige campos de un borrador propio
 *   POST  /api/reports/:id/confirm   BORRADOR → ENVIADO
 *   GET   /api/reports?mine=1        mis reportes, del más reciente al más antiguo
 *   GET   /api/reports/:id           el autor o supervisión (supervisor, HSE)
 *
 * No hay DELETE: los reportes nunca se borran (RNF-08). Las rutas del supervisor (ack, asignar,
 * cerrar, anular, deshacer, emergencia) son de BE8 y se registran desde su propio módulo.
 */
import {
  ApiError,
  ConfirmResponse,
  DraftRequest,
  DraftResponse,
  IdParams,
  MyReportsQuery,
  ReportListResponse,
  ReportPatchRequest,
  ReportPatchResponse,
  ReportResponse,
} from '@safemine/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { PrismaClient } from '../../db/client';
import type { LlmProvider } from '../llm-gateway';
import { setReportEventLogger } from './events';
import type { ReportViewer } from './mappers';
import {
  confirmReport,
  correctReport,
  createDraft,
  getReportForViewer,
  listMyReports,
  ReportServiceError,
} from './service';

export interface ReportRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
  /** Proveedor LLM; por defecto `app.llm` (lo decora el módulo llm-gateway). */
  llm?: LlmProvider;
  /** Reloj (tests). */
  now?: () => Date;
}

/**
 * `DraftRequest` del contrato más `clientId`, el identificador que genera el celular para que la
 * cola offline (FE6, RF-20) pueda reintentar sin duplicar reportes.
 */
export const DraftBody = DraftRequest.extend({
  clientId: z.string().trim().min(1).max(100).optional(),
});

/**
 * Body vacío. `EmptyBody` del contrato es `optional()`, pero Fastify entrega `null` cuando la
 * petición no trae body (un `fetch` POST sin body), así que aquí también se acepta `null`.
 */
export const NoBody = z.object({}).nullish();

/** Respuestas de error de negocio (404, 409). 401/403 de la autenticación usan el formato de B3. */
const errors = { 404: ApiError, 409: ApiError } as const;

function viewerOf(request: FastifyRequest): ReportViewer {
  return { id: request.user.sub, role: request.user.role };
}

function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof ReportServiceError) {
    return reply.code(error.statusCode).send({
      error: error.code,
      mensaje: error.userMessage,
      ...(error.details !== undefined ? { detalles: error.details } : {}),
    });
  }
  throw error;
}

const reportRoutes: FastifyPluginAsyncZod<ReportRoutesOptions> = async (app, opts) => {
  const { prisma, now } = opts;
  setReportEventLogger(app.log);

  const llm = (): LlmProvider => {
    const provider = opts.llm ?? (app.hasDecorator('llm') ? app.llm : undefined);
    if (!provider) throw new Error('No hay proveedor LLM: registra el módulo llm-gateway.');
    return provider;
  };

  app.post(
    '/reports/draft',
    {
      onRequest: [app.requireRole('operario')],
      schema: { body: DraftBody, response: { 200: DraftResponse, ...errors } },
    },
    async (request, reply) => {
      try {
        const { response, repetido } = await createDraft(viewerOf(request), request.body, {
          prisma,
          llm: llm(),
          now,
        });
        if (repetido) reply.header('x-idempotent-replay', 'true');
        return response;
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.patch(
    '/reports/:id',
    {
      onRequest: [app.requireRole('operario')],
      schema: {
        params: IdParams,
        body: ReportPatchRequest,
        response: { 200: ReportPatchResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await correctReport(viewerOf(request), request.params.id, request.body, {
          prisma,
          now,
        });
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/:id/confirm',
    {
      onRequest: [app.requireRole('operario')],
      schema: { params: IdParams, body: NoBody, response: { 200: ConfirmResponse, ...errors } },
    },
    async (request, reply) => {
      try {
        return await confirmReport(viewerOf(request), request.params.id, { prisma, now });
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.get(
    '/reports',
    {
      onRequest: [app.requireRole('operario')],
      schema: { querystring: MyReportsQuery, response: { 200: ReportListResponse } },
    },
    // Por ahora la lista es siempre la del propio operario (`mine=1`); la de la sala es
    // `GET /rooms/:id/reports` (BE8).
    async (request) => ({ reports: await listMyReports(viewerOf(request), request.query, prisma) }),
  );

  app.get(
    '/reports/:id',
    {
      onRequest: [app.authenticate],
      schema: { params: IdParams, response: { 200: ReportResponse, ...errors } },
    },
    async (request, reply) => {
      try {
        return { report: await getReportForViewer(viewerOf(request), request.params.id, prisma) };
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
};

export default reportRoutes;
