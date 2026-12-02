import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSpeechInput } from '../WebSpeechInput';
import type { RecognitionCtor } from '../WebSpeechInput';
import { WhisperInput } from '../WhisperInput';
import { createSpeechInput } from '../createSpeechInput';
import { AUDIO_CONSTRAINTS, SpeechInputError } from '../types';
import { FakeRecognition, fakeMediaDevices } from './mocks';

const Ctor = FakeRecognition as unknown as RecognitionCtor;

beforeEach(() => {
  FakeRecognition.instances = [];
});

describe('WebSpeechInput', () => {
  it('pide el micrófono con AEC, supresión de ruido y AGC, y reconoce en es-PE', async () => {
    const { mediaDevices, track } = fakeMediaDevices();
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices });
    await input.start();
    expect(mediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: AUDIO_CONSTRAINTS });
    expect(AUDIO_CONSTRAINTS).toMatchObject({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    });
    const rec = FakeRecognition.instances[0]!;
    expect(rec.lang).toBe('es-PE');
    expect(rec.interimResults).toBe(true);
    expect(rec.start).toHaveBeenCalledWith(track);
    expect(input.listening).toBe(true);
  });

  it('en Android no abre getUserMedia y reanuda tras cada pausa hasta que se cierra', async () => {
    const { mediaDevices } = fakeMediaDevices();
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices, android: true });
    await input.start();
    expect(mediaDevices.getUserMedia).not.toHaveBeenCalled();
    const first = FakeRecognition.instances[0]!;
    expect(first.continuous).toBe(false);
    first.emit('derrame de aceite', true, 0.8);
    first.onend?.(); // pausa: el motor de Android se detiene solo
    expect(input.listening).toBe(true);
    FakeRecognition.instances[1]!.emit('en zona 3', false);
    const result = await input.stop();
    expect(result.texto).toBe('derrame de aceite en zona 3');
    expect(FakeRecognition.instances).toHaveLength(2);
    expect(input.listening).toBe(false);
  });

  it('en Android un error de permiso no entra en bucle de reintentos', async () => {
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices: null, android: true });
    await input.start();
    const rec = FakeRecognition.instances[0]!;
    rec.fail('not-allowed');
    rec.onend?.();
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(input.listening).toBe(false);
  });

  it('entrega parciales y el resultado final con su confianza', async () => {
    const { mediaDevices, track } = fakeMediaDevices();
    const onPartial = vi.fn();
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices });
    await input.start({ onPartial });
    const rec = FakeRecognition.instances[0]!;
    rec.emit('derrame de', false);
    rec.emit('derrame de aceite', true, 0.8);
    rec.emit('en zona', false);
    expect(onPartial).toHaveBeenLastCalledWith('derrame de aceite en zona');
    rec.emit('en zona 3', true, 0.6);
    const result = await input.stop();
    expect(result.texto).toBe('derrame de aceite en zona 3');
    expect(result.confianza).toBeCloseTo(0.7);
    expect(result.motor).toBe('webspeech');
    expect(track.stop).toHaveBeenCalled(); // micrófono liberado (RNF-16)
    expect(input.listening).toBe(false);
  });

  it('si es-PE no está disponible, reintenta con es-ES', async () => {
    const { mediaDevices } = fakeMediaDevices();
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices });
    await input.start();
    FakeRecognition.instances[0]!.fail('language-not-supported');
    expect(FakeRecognition.instances).toHaveLength(2);
    expect(FakeRecognition.instances[1]!.lang).toBe('es-ES');
    expect(input.lang).toBe('es-ES');
  });

  it('permiso denegado rechaza con un código propio', async () => {
    const mediaDevices = {
      getUserMedia: vi.fn(async () => {
        throw Object.assign(new Error('x'), { name: 'NotAllowedError' });
      }),
    };
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices });
    await expect(input.start()).rejects.toMatchObject({ code: 'permiso_denegado' });
    expect(input.listening).toBe(false);
  });

  it('sin red, stop() rechaza con sin_red', async () => {
    const { mediaDevices } = fakeMediaDevices();
    const onError = vi.fn();
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices });
    await input.start({ onError });
    FakeRecognition.instances[0]!.fail('network');
    expect(onError).toHaveBeenCalledWith(expect.any(SpeechInputError));
    await expect(input.stop()).rejects.toMatchObject({ code: 'sin_red' });
  });

  it('abort() descarta el audio y libera el micrófono', async () => {
    const { mediaDevices, track } = fakeMediaDevices();
    const input = new WebSpeechInput({ recognitionCtor: Ctor, mediaDevices });
    await input.start();
    input.abort();
    expect(FakeRecognition.instances[0]!.abort).toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
    expect(input.listening).toBe(false);
  });

  it('sin SpeechRecognition, start() rechaza con no_soportado', async () => {
    const input = new WebSpeechInput({ recognitionCtor: null, mediaDevices: null });
    await expect(input.start()).rejects.toMatchObject({ code: 'no_soportado' });
  });
});

describe('WhisperInput', () => {
  class FakeRecorder {
    static isTypeSupported = (t: string) => t === 'audio/webm';
    state: 'inactive' | 'recording' = 'inactive';
    mimeType = 'audio/webm';
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) });
      this.onstop?.();
    }
  }

  it('graba y envía el audio a POST /api/stt', async () => {
    const { mediaDevices } = fakeMediaDevices();
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ texto: ' derrame en zona 3 ', confianza: 0.88 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const input = new WhisperInput({
      mediaDevices,
      recorderCtor: FakeRecorder as unknown as typeof MediaRecorder,
      fetch: fetchMock as unknown as typeof fetch,
      getAuthToken: () => 'jwt',
    });
    await input.start();
    const result = await input.stop();
    expect(result).toMatchObject({ texto: 'derrame en zona 3', confianza: 0.88, motor: 'whisper' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/stt');
    expect(init.method).toBe('POST');
    expect((init.body as FormData).get('audio')).toBeInstanceOf(Blob);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt');
  });

  it('si la red falla, rechaza con sin_red', async () => {
    const { mediaDevices } = fakeMediaDevices();
    const input = new WhisperInput({
      mediaDevices,
      recorderCtor: FakeRecorder as unknown as typeof MediaRecorder,
      fetch: (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
    });
    await input.start();
    await expect(input.stop()).rejects.toMatchObject({ code: 'sin_red' });
  });
});

describe('createSpeechInput', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  });

  it('elige Web Speech si el navegador la tiene', () => {
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRecognition;
    expect(createSpeechInput()?.kind).toBe('webspeech');
  });

  it('devuelve null si no hay ningún motor (jsdom sin MediaRecorder)', () => {
    expect(createSpeechInput()).toBeNull();
  });
});
