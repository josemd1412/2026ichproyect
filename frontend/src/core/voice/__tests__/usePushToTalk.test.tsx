import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Feedback } from '../../feedback';
import type { TelemetryClient } from '../../telemetry';
import { SpeechOutput } from '../SpeechOutput';
import { MAX_CAPTURE_MS, TOO_SHORT_MESSAGE, usePushToTalk } from '../usePushToTalk';
import type { UsePushToTalkOptions } from '../usePushToTalk';
import type { SpeechInput, SpeechResult } from '../types';
import { FakeSynth, FakeUtterance } from './mocks';

afterEach(cleanup);

function setup(overrides: Partial<UsePushToTalkOptions> = {}) {
  let clock = 0;
  const synth = new FakeSynth();
  const output = new SpeechOutput({
    synth: synth as unknown as SpeechSynthesis,
    utteranceCtor: FakeUtterance as unknown as typeof SpeechSynthesisUtterance,
  });
  let finalResult: SpeechResult = {
    texto: 'derrame de aceite en zona 3',
    confianza: 0.9,
    latenciaMs: 120,
    motor: 'webspeech',
  };
  const input: SpeechInput & { start: ReturnType<typeof vi.fn> } = {
    kind: 'webspeech',
    listening: false,
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => finalResult),
    abort: vi.fn(),
  };
  const feedback: Feedback = { vibrate: vi.fn(() => true), beep: vi.fn(() => true) };
  const telemetry: TelemetryClient = {
    sessionId: 'test',
    trackLatency: vi.fn(),
    trackBargeIn: vi.fn(),
    flush: vi.fn(async () => undefined),
  };
  const options: UsePushToTalkOptions = {
    input,
    output,
    feedback,
    telemetry,
    now: () => clock,
    ...overrides,
  };
  return {
    synth,
    output,
    input,
    feedback,
    telemetry,
    options,
    advance: (ms: number) => {
      clock += ms;
    },
    setResult: (r: Partial<SpeechResult>) => {
      finalResult = { ...finalResult, ...r };
    },
  };
}

describe('usePushToTalk', () => {
  it('al presionar: bip de apertura y vibración corta antes de abrir el micrófono', () => {
    const t = setup();
    const { result } = renderHook(() => usePushToTalk(t.options));
    act(() => result.current.press());
    expect(t.feedback.beep).toHaveBeenCalledWith('apertura');
    expect(t.feedback.vibrate).toHaveBeenCalledWith('corta');
    expect(t.input.start).toHaveBeenCalled();
    expect(result.current.state).toBe('escuchando');
  });

  it('barge-in: si el TTS está hablando, se cancela al presionar', () => {
    const t = setup();
    const onBargeIn = vi.fn();
    const { result } = renderHook(() => usePushToTalk({ ...t.options, onBargeIn }));
    void t.output.speak('Derrame en zona 3, severidad media. ¿Lo envío?');
    expect(t.output.speaking).toBe(true);
    const cancelSpy = vi.spyOn(t.output, 'cancel');

    act(() => result.current.press());

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(t.synth.cancel).toHaveBeenCalled();
    expect(t.output.speaking).toBe(false);
    expect(onBargeIn).toHaveBeenCalled();
    expect(t.telemetry.trackBargeIn).toHaveBeenCalledTimes(1);
    // El barge-in ocurre antes de abrir el micrófono.
    expect(cancelSpy.mock.invocationCallOrder[0]!).toBeLessThan(
      t.input.start.mock.invocationCallOrder[0]!,
    );
  });

  it('sin TTS activo no cancela ni registra barge-in', () => {
    const t = setup();
    const cancelSpy = vi.spyOn(t.output, 'cancel');
    const { result } = renderHook(() => usePushToTalk(t.options));
    act(() => result.current.press());
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(t.telemetry.trackBargeIn).not.toHaveBeenCalled();
  });

  it('descarta el audio de < 1 s con un aviso', () => {
    const t = setup();
    const onTooShort = vi.fn();
    const onResult = vi.fn();
    const { result } = renderHook(() => usePushToTalk({ ...t.options, onTooShort, onResult }));
    act(() => result.current.press());
    t.advance(600);
    act(() => result.current.release());

    expect(t.feedback.beep).toHaveBeenCalledWith('cierre');
    expect(t.input.abort).toHaveBeenCalled();
    expect(t.input.stop).not.toHaveBeenCalled();
    expect(onTooShort).toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
    expect(result.current.message).toBe(TOO_SHORT_MESSAGE);
    expect(result.current.state).toBe('inactivo');
    expect(t.synth.speak.mock.calls[0]![0].text).toBe(TOO_SHORT_MESSAGE);
  });

  it('con ≥ 1 s: llama a onRelease al instante y luego entrega el resultado con su intención', async () => {
    const t = setup();
    const onRelease = vi.fn();
    const onResult = vi.fn();
    const { result } = renderHook(() => usePushToTalk({ ...t.options, onRelease, onResult }));
    act(() => result.current.press());
    t.advance(2500);
    await act(async () => result.current.release());

    expect(onRelease).toHaveBeenCalled();
    expect(onRelease.mock.invocationCallOrder[0]!).toBeLessThan(
      onResult.mock.invocationCallOrder[0]!,
    );
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        texto: 'derrame de aceite en zona 3',
        duracionMs: 2500,
        turno: 1,
        comando: { intencion: 'texto_libre', texto: 'derrame de aceite en zona 3' },
      }),
    );
    expect(t.telemetry.trackLatency).toHaveBeenCalledWith('asr', 120, {
      fallo: false,
      confianza: 0.9,
      turno: 1,
    });
    expect(result.current.state).toBe('inactivo');
  });

  it('un comando reconocido llega como intención determinista', async () => {
    const t = setup();
    t.setResult({ texto: 'emergencia', confianza: 0.5 });
    const onResult = vi.fn();
    const { result } = renderHook(() => usePushToTalk({ ...t.options, onResult }));
    act(() => result.current.press());
    t.advance(1200);
    await act(async () => result.current.release());
    expect(onResult.mock.calls[0]![0].comando).toEqual({ intencion: 'emergencia' });
  });

  it('un toque abre el micrófono y otro lo cierra; menú contextual bloqueado', async () => {
    const t = setup();
    function Button() {
      const ptt = usePushToTalk(t.options);
      return (
        <button type="button" {...ptt.bind}>
          {ptt.state}
        </button>
      );
    }
    render(<Button />);
    const button = screen.getByRole('button');

    fireEvent.click(button);
    expect(button.textContent).toBe('escuchando');
    t.advance(1500);
    await act(async () => {
      fireEvent.click(button);
    });
    expect(t.input.stop).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe('inactivo');

    expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.contextMenu(button)).toBe(false); // preventDefault
  });

  it('se cierra solo al llegar a la duración máxima', async () => {
    vi.useFakeTimers();
    try {
      const t = setup();
      const { result } = renderHook(() => usePushToTalk(t.options));
      act(() => result.current.press());
      t.advance(MAX_CAPTURE_MS);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(MAX_CAPTURE_MS);
      });
      expect(t.input.stop).toHaveBeenCalledTimes(1);
      expect(result.current.state).toBe('inactivo');
    } finally {
      vi.useRealTimers();
    }
  });

  it('cada pulsación de volumen alterna la captura donde el navegador la entrega', () => {
    const t = setup();
    const { result } = renderHook(() => usePushToTalk(t.options));
    const tecla = () =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'AudioVolumeUp' }));
      });
    tecla();
    expect(result.current.state).toBe('escuchando');
    tecla();
    expect(result.current.state).toBe('inactivo');
  });

  it('si el micrófono falla, avisa sin lanzar errores', async () => {
    const t = setup();
    t.input.start.mockRejectedValueOnce(
      Object.assign(new Error('x'), { code: 'permiso_denegado' }),
    );
    const onError = vi.fn();
    const { result } = renderHook(() => usePushToTalk({ ...t.options, onError }));
    await act(async () => result.current.press());
    expect(onError).toHaveBeenCalled();
    expect(result.current.state).toBe('inactivo');
    expect(t.feedback.beep).toHaveBeenCalledWith('aviso');
  });
});
