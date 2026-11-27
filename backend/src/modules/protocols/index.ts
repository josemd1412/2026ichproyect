/**
 * Interfaz pública del módulo de protocolos (BE5). BE6 (triage) la usa para el RAG ligero:
 *
 *   const protocolo = await findProtocol(triage.tipo, transcripcion);
 *   tts(formatCitation(protocolo)); // "Según el protocolo P-DER-01: …"
 */
export {
  GENERIC_INSTRUCTION,
  GENERIC_PROTOCOL_CODE,
  MAX_IMMEDIATE_STEPS,
  MAX_WORDS_PER_STEP,
  countWords,
  extractKeywords,
  formatCitation,
  formatDetail,
  genericProtocol,
  isGenericProtocol,
  normalize,
  pickBestProtocol,
  scoreProtocol,
} from './catalog';
export { findProtocol, getProtocolById, listProtocols, toProtocol } from './service';
export type { ProtocolFilter } from './service';
