export {
  CommandParser,
  parseCommand,
  normalizeTranscript,
  MIN_CONFIDENCE_ISOLATED_YES,
} from './CommandParser';
export type { ParsedCommand, Intent, CorrectableField, ParseOptions } from './CommandParser';
export {
  SpeechOutput,
  getSpeechOutput,
  clampRate,
  pickSpanishVoice,
  MIN_RATE,
  MAX_RATE,
  RATE_STEP,
} from './SpeechOutput';
export type {
  SpeechOutputEvent,
  SpeechOutputListener,
  SpeechOutputOptions,
  SpeakOptions,
} from './SpeechOutput';
export { WebSpeechInput, getRecognitionCtor } from './WebSpeechInput';
export type { WebSpeechInputOptions } from './WebSpeechInput';
export { WhisperInput } from './WhisperInput';
export type { WhisperInputOptions } from './WhisperInput';
export { createSpeechInput, isWebSpeechAvailable, isWhisperAvailable } from './createSpeechInput';
export type { CreateSpeechInputOptions } from './createSpeechInput';
export { SpeechInputError, AUDIO_CONSTRAINTS } from './types';
export type {
  SpeechInput,
  SpeechInputHandlers,
  SpeechInputKind,
  SpeechInputErrorCode,
  SpeechResult,
} from './types';
export {
  usePushToTalk,
  MAX_CAPTURE_MS,
  TOO_SHORT_MESSAGE,
  NO_SPEECH_MESSAGE,
  MIN_CAPTURE_MS,
  VOLUME_KEYS,
} from './usePushToTalk';
export type {
  UsePushToTalk,
  UsePushToTalkOptions,
  PushToTalkResult,
  PushToTalkState,
  PushToTalkBindings,
} from './usePushToTalk';
