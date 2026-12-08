/**
 * Clasificador por reglas (BE4): respaldo determinista del LLM, usado en el backend (BE6) y offline
 * en el cliente (FE6). El set de prueba `TEST_PHRASES` no se exporta: solo lo usan las pruebas.
 */
export {
  classifyByRules,
  isProvisional,
  RULES_MAX_CONFIDENCE,
  type RulesClassifierOptions,
  type RulesTriageResult,
  type VocabularyTerm,
} from './classify.js';
export { normalizeText } from './normalize.js';
export { DEFAULT_SEVERITY } from './dictionary.js';
