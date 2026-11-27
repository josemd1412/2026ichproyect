/**
 * Interfaz pública de la personalización continua (BE9), para FE4, FE7 y otros módulos:
 *
 *   const { vocabularioArea, vocabularioUsuario, pistasStt } = await getVocabularyContext(prisma, userId);
 *   const franja = peakUsageHour(profile.horasUso); // "07"
 *
 * El plugin (`routes.ts`) lo monta `modules/personalization/routes.ts`.
 */
export { MAX_EMOTIONS, detectDeclaredEmotions, recordEmotions } from './emotions';
export {
  USAGE_TIME_ZONE,
  measureWordsPerMinute,
  peakUsageHour,
  recordSpeechRate,
  recordUsageHour,
  usageHourKey,
} from './usage';
export {
  LEARN_THRESHOLD,
  deletePersonalVocab,
  extractPairs,
  getVocabularyContext,
  learnFromCorrection,
  listPersonalVocab,
  type CorrectionPair,
  type VocabularyContext,
} from './vocabulary';
export { default as personalizationRoutes, type PersonalizationOptions } from './routes';
