/**
 * Rutas de alertas, gestión del supervisor y emergencia (BE8; arquitectura §8):
 *
 *   POST  /api/reports/:id/ack        supervisor, hse, brigada   ENVIADO → RECIBIDO
 *   POST  /api/reports/:id/assign     supervisor, hse            → EN_ATENCION + acción correctiva
 *   POST  /api/reports/:id/close      supervisor, hse            EN_ATENCION → CERRADO
 *   POST  /api/reports/:id/void       supervisor, hse            → ANULADO (falsa alarma, duplicado)
 *   PATCH /api/reports/:id/severity   supervisor, hse            severidad final al instante (EVF.6)
 *   GET   /api/rooms/:id/reports      supervisor, hse, brigada   dashboard de la sala (brigada: rojas)
 *   POST  /api/reports/:id/undo       operario (autor)           deshacer ≤ 10 s / falsa alarma
 *   POST  /api/reports/:id/cancel     operario (autor)           cancelar un borrador
 *   POST  /api/reports/emergency      operario                   emergencia sin LLM
 *   PATCH /api/reports/:id/emergency  operario (autor)           completar la descripción
 *   POST  /api/rooms/me/help          operario                   aviso de ayuda a la sala
 *
 * Además se suscribe al bus de reportes: `confirmado` → `report:new` (sala y, si es rojo, brigada).
 */
import {
  ApiError,
  apiContract,
  AssignResponse,
  EmergencyResponse,
  HelpResponse,
  ReportListResponse,
  ReportResponse,
} from '@safemine/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { getPrisma, type PrismaClient } from '../../db/client';
import { ReportServiceError, type ReportViewer } from '../reports';
import type { AlertClock } from './escalation';
import { AlertsService } from './service';

export interface AlertRoutesOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
  /** Reloj de negocio (ventana de deshacer). */
  now?: () => Date;
  /** Reloj del escalamiento (tests). */
  clock?: AlertClock;
  /** Espera antes de escalar (por defecto 30 s). */
  escalationMs?: number;
  /** Se llama con el servicio ya montado (tests). */
  onReady?: (service: AlertsService) => void;
}

const C = apiContract;
/**
 * Errores de negocio con formato `ApiError`. Los 400 de validación y los 401/403 de la autenticación
 * usan el formato propio de Fastify y de B3, por eso no se declaran aquí.
 */
const errors = { 404: ApiError, 409: ApiError } as const;

/** Fastify entrega `null` cuando un POST llega sin body: ack y close lo aceptan. */
const AckBody = C.ackReport.body.nullable();
const CloseBody = C.closeReport.body.nullable();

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

const alertRoutes: FastifyPluginAsyncZod<AlertRoutesOptions> = async (app, opts) => {
  const service = new AlertsService({
    prisma: opts.prisma ?? getPrisma(),
    now: opts.now,
    log: app.log,
    clock: opts.clock,
    escalationMs: opts.escalationMs,
    connectedSupervisors: async (exceptChannel) => {
      const sockets = await app.io.fetchSockets();
      const ids = new Set<string>();
      for (const s of sockets) {
        const user = s.data.user;
        if (user?.role !== 'supervisor') continue;
        if (exceptChannel && s.rooms.has(exceptChannel)) continue;
        ids.add(user.sub);
      }
      return [...ids];
    },
  });
  service.attach();
  app.addHook('onClose', async () => service.detach());
  opts.onReady?.(service);

  const supervision = app.requireRole(...C.closeReport.access);

  app.post(
    '/reports/:id/ack',
    {
      onRequest: [app.requireRole(...C.ackReport.access)],
      schema: {
        params: C.ackReport.params,
        body: AckBody,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.ack(viewerOf(request), request.params.id, request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/:id/assign',
    {
      onRequest: [supervision],
      schema: {
        params: C.assignReport.params,
        body: C.assignReport.body,
        response: { 200: AssignResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.assign(viewerOf(request), request.params.id, request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/:id/close',
    {
      onRequest: [supervision],
      schema: {
        params: C.closeReport.params,
        body: CloseBody,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.close(viewerOf(request), request.params.id, request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/:id/void',
    {
      onRequest: [supervision],
      schema: {
        params: C.voidReport.params,
        body: C.voidReport.body,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.voidReport(viewerOf(request), request.params.id, request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.patch(
    '/reports/:id/severity',
    {
      onRequest: [app.requireRole(...C.changeSeverity.access)],
      schema: {
        params: C.changeSeverity.params,
        body: C.changeSeverity.body,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.changeSeverity(viewerOf(request), request.params.id, request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.get(
    '/rooms/:id/reports',
    {
      onRequest: [app.requireRole(...C.roomReports.access)],
      schema: {
        params: C.roomReports.params,
        querystring: C.roomReports.query,
        response: { 200: ReportListResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return {
          reports: await service.listRoom(viewerOf(request), request.params.id, request.query),
        };
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/:id/undo',
    {
      onRequest: [app.requireRole(...C.undoReport.access)],
      schema: {
        params: C.undoReport.params,
        body: C.undoReport.body,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.undo(viewerOf(request), request.params.id);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/:id/cancel',
    {
      onRequest: [app.requireRole(...C.cancelReport.access)],
      schema: {
        params: C.cancelReport.params,
        body: C.cancelReport.body,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.cancel(viewerOf(request), request.params.id);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/reports/emergency',
    {
      onRequest: [app.requireRole(...C.emergency.access)],
      schema: { body: C.emergency.body, response: { 200: EmergencyResponse, ...errors } },
    },
    async (request, reply) => {
      try {
        return await service.emergency(viewerOf(request), request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.patch(
    '/reports/:id/emergency',
    {
      onRequest: [app.requireRole(...C.completeEmergency.access)],
      schema: {
        params: C.completeEmergency.params,
        body: C.completeEmergency.body,
        response: { 200: ReportResponse, ...errors },
      },
    },
    async (request, reply) => {
      try {
        return await service.completeEmergency(viewerOf(request), request.params.id, request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  app.post(
    '/rooms/me/help',
    {
      onRequest: [app.requireRole(...C.helpRequest.access)],
      schema: {
        body: C.helpRequest.body,
        response: { 200: HelpResponse, 409: ApiError, 503: ApiError },
      },
    },
    async (request, reply) => {
      try {
        return await service.help(viewerOf(request), request.body);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
};

export default alertRoutes;
