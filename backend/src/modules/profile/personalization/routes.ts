/**
 * Plugin de personalización continua (BE9; HU-11, HU-12; RF-16, RF-17; RNF-09; CU-12).
 *
 *   GET    /api/me/vocab        "Lo que aprendí de ti": términos personales aprendidos
 *   DELETE /api/me/vocab/:id    borra uno de esos términos
 *
 * Además se suscribe al bus de reportes (BE7):
 *   `creado`    → emociones declaradas e inferida (con consentimiento) y horario de uso.
 *   `corregido` → vocabulario aprendido tras 2 correcciones iguales (con consentimiento).
 * Y mide las palabras por minuto con un hook `onResponse` de `POST /api/reports/draft` cuando el
 * cliente envía `duracionAudioMs` (el evento `creado` no trae ese dato).
 *
 * El plugin no crea un contexto encapsulado (`skip-override`, como `fastify-plugin`): así el hook
 * alcanza a las rutas de `reports`, que se registran después (orden alfabético del cargador:
 * `personalization` < `reports`). Los errores de los listeners y del hook se registran en el log y
 * nunca rompen la petición.
 */
import {
  ApiError,
  DeletedResponse,
  IdParams,
  VocabListResponse,
  type DraftRequest,
} from '@safemine/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { getPrisma, type PrismaClient } from '../../../db/client';
import { onReportEvent } from '../../reports';
import { recordEmotions } from './emotions';
import { recordSpeechRate, recordUsageHour } from './usage';
import { deletePersonalVocab, learnFromCorrection, listPersonalVocab } from './vocabulary';

export interface PersonalizationOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
}

const DRAFT_URL = '/api/reports/draft';

const personalizationRoutes: FastifyPluginAsyncZod<PersonalizationOptions> = async (app, opts) => {
  const db = (): PrismaClient => opts.prisma ?? getPrisma();

  const offCreated = onReportEvent('creado', async (event) => {
    const userId = event.row.autorId;
    await recordEmotions(db(), {
      userId,
      transcripcion: event.transcripcion,
      emocionInferida: event.triage.resultado.emocionInferida,
      en: event.en,
    });
    await recordUsageHour(db(), userId, new Date(event.en));
  });

  const offCorrected = onReportEvent('corregido', async (event) => {
    if (!event.actorId) return;
    await learnFromCorrection(db(), {
      userId: event.actorId,
      transcripcion: event.transcripcion,
      cambios: event.cambios,
      tipo: event.row.tipo,
    });
  });

  app.addHook('onClose', async () => {
    offCreated();
    offCorrected();
  });

  // Palabras por minuto (RF-16, HU-11 criterio 3): solo borradores nuevos con duración del audio.
  app.addHook('onResponse', async (request, reply) => {
    if (request.method !== 'POST' || request.routeOptions.url !== DRAFT_URL) return;
    if (reply.statusCode !== 200 || reply.getHeader('x-idempotent-replay') === 'true') return;
    const body = request.body as Partial<DraftRequest> | null | undefined;
    const userId = (request.user as { sub?: string } | undefined)?.sub;
    if (!userId || !body?.texto || typeof body.duracionAudioMs !== 'number') return;
    try {
      await recordSpeechRate(db(), userId, body.texto, body.duracionAudioMs);
    } catch (err) {
      request.log.error({ err }, 'No se pudo actualizar las palabras por minuto del perfil.');
    }
  });

  app.get(
    '/me/vocab',
    { onRequest: [app.authenticate], schema: { response: { 200: VocabListResponse } } },
    async (request) => ({ terms: await listPersonalVocab(db(), request.user.sub) }),
  );

  app.delete(
    '/me/vocab/:id',
    {
      onRequest: [app.authenticate],
      schema: { params: IdParams, response: { 200: DeletedResponse, 404: ApiError } },
    },
    async (request, reply) => {
      const deleted = await deletePersonalVocab(db(), request.user.sub, request.params.id);
      if (!deleted) {
        return reply.code(404).send({
          error: 'termino_no_encontrado',
          mensaje: 'No encontramos ese término en lo que aprendí de ti.',
        });
      }
      return { ok: true as const };
    },
  );
};

// Sin encapsulación (equivalente a `fastify-plugin`), para que el hook `onResponse` llegue a `reports`.
(personalizationRoutes as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;

export default personalizationRoutes;
