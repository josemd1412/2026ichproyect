import { vi } from 'vitest';
import type { Recognition, RecognitionErrorEvent, RecognitionEvent } from '../WebSpeechInput';

/** `speechSynthesis` simulado: `speak` queda "hablando" hasta `finishCurrent()` o `cancel()`. */
export class FakeSynth {
  speaking = false;
  pending = false;
  queue: FakeUtterance[] = [];
  voices: Array<{ lang: string; name: string }> = [
    { lang: 'en-US', name: 'English' },
    { lang: 'es-ES', name: 'Español (España)' },
    { lang: 'es-US', name: 'Español (EE. UU.)' },
  ];
  speak = vi.fn((u: FakeUtterance) => {
    this.queue.push(u);
    this.speaking = true;
    u.onstart?.();
  });
  cancel = vi.fn(() => {
    this.speaking = false;
    this.queue = [];
  });
  getVoices = vi.fn(() => this.voices);
  finishCurrent(): void {
    const u = this.queue.shift();
    this.speaking = this.queue.length > 0;
    u?.onend?.();
  }
}

export class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  volume = 1;
  voice: unknown = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

/** `SpeechRecognition` simulado, controlado desde el test. */
export class FakeRecognition implements Recognition {
  static instances: FakeRecognition[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((event: RecognitionEvent) => void) | null = null;
  onerror: ((event: RecognitionErrorEvent) => void) | null = null;
  onend: (() => void) | null = null;
  onstart: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => queueMicrotask(() => this.onend?.()));
  abort = vi.fn(() => queueMicrotask(() => this.onend?.()));
  private results: Array<{ transcript: string; confidence: number; isFinal: boolean }> = [];

  constructor() {
    FakeRecognition.instances.push(this);
  }

  emit(transcript: string, isFinal: boolean, confidence = 0.9): void {
    const last = this.results[this.results.length - 1];
    const resultIndex = last && !last.isFinal ? this.results.length - 1 : this.results.length;
    this.results[resultIndex] = { transcript, confidence: isFinal ? confidence : 0, isFinal };
    const list = this.results.map((r) =>
      Object.assign([{ transcript: r.transcript, confidence: r.confidence }], {
        isFinal: r.isFinal,
      }),
    );
    this.onresult?.({ resultIndex, results: list as unknown as RecognitionEvent['results'] });
  }

  fail(error: string): void {
    this.onerror?.({ error });
  }
}

export function fakeMediaDevices() {
  const track = { stop: vi.fn(), kind: 'audio' };
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [track],
  } as unknown as MediaStream;
  return {
    track,
    stream,
    mediaDevices: { getUserMedia: vi.fn(async () => stream) },
  };
}
