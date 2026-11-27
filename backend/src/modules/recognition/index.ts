/**
 * Interfaz pública del módulo de reconocimiento (BE10), para FE7, BE12 y el orquestador:
 *
 *   // Reconocimiento al confirmar (ya se aplica solo con el hook de `routes.ts`; esta función
 *   // queda para quien confirme fuera de HTTP). Idempotente por reporte:
 *   const reconocimiento = await buildRecognition(userId, reportId);
 *
 *   // Insignias y racha:
 *   await getRecognitionService().evaluateBadges(userId, reportId);
 *
 * Las rutas se registran solas desde `routes.ts` (ver la lista en ese archivo).
 */
import { getPrisma } from '../../db/client';
import { RecognitionService, type ConfirmRecognition } from './service';

export {
  FIRST_REPORT,
  GUARDIAN_CLOSED_REPORTS,
  GUARDIAN_PREFIX,
  HAWK_EYE,
  HAWK_EYE_WEEKLY_REPORTS,
  TEAM_BACKING,
  TEAM_BACKING_RECOGNITIONS,
  badgeText,
  guardianBadgeId,
} from './badges';
export {
  THANKS_VARIANTS,
  pickThanks,
  shiftSummaryMessage,
  supervisorMessage,
  variantOf,
} from './messages';
export {
  PUBLIC_TYPES,
  RecognitionError,
  RecognitionService,
  VALID_STATES,
  WEEK_MS,
  shiftStart,
  toApiRecognition,
  type ConfirmRecognition,
  type RecognitionServiceOptions,
} from './service';
export type { RecognitionRoutesOptions } from './routes';

let shared: RecognitionService | null = null;

/** Servicio con el Prisma compartido (fuera de las rutas). */
export function getRecognitionService(): RecognitionService {
  shared ??= new RecognitionService({ prisma: getPrisma() });
  return shared;
}

/** Agradecimiento, racha e insignias nuevas para un reporte recién confirmado (HU-13 c. 1–2). */
export function buildRecognition(userId: string, reportId: string): Promise<ConfirmRecognition> {
  return getRecognitionService().buildRecognition(userId, reportId);
}
