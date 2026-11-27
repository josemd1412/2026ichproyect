import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { EMERGENCY_HOLD_HINT, EMERGENCY_HOLD_LABEL, EMERGENCY_HOLD_MS } from '../emergencyCopy';
import '../emergency.css';

export interface EmergencyHoldButtonProps {
  /** Se completó el anillo: enviar la alerta. */
  onComplete: () => void;
  /** Se soltó antes de tiempo: no se envía nada. */
  onCancel?: () => void;
  holdMs?: number;
  disabled?: boolean;
}

const TICK_MS = 50;
/** Circunferencia del anillo (r = 44 en un viewBox de 100). */
const RING = 2 * Math.PI * 44;

/**
 * Botón "EMERGENCIA" de P02 (HU-07, criterios 1 y 2): hay que mantenerlo presionado 2 s mientras
 * se llena un anillo de progreso. Si se suelta antes, no se envía nada (prevención de activación
 * accidental, también con guantes). Funciona con toque, mouse y teclado (espacio/Enter).
 */
export function EmergencyHoldButton({
  onComplete,
  onCancel,
  holdMs = EMERGENCY_HOLD_MS,
  disabled = false,
}: EmergencyHoldButtonProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const startedAt = useRef<number | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const done = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  function clearTimers() {
    if (tick.current !== null) clearInterval(tick.current);
    if (done.current !== null) clearTimeout(done.current);
    tick.current = null;
    done.current = null;
  }

  useEffect(() => clearTimers, []);

  function start() {
    if (disabled || startedAt.current !== null) return;
    const begin = Date.now();
    startedAt.current = begin;
    setHolding(true);
    setProgress(0);
    tick.current = setInterval(() => {
      setProgress(Math.min(1, (Date.now() - begin) / holdMs));
    }, TICK_MS);
    done.current = setTimeout(() => {
      clearTimers();
      startedAt.current = null;
      setHolding(false);
      setProgress(0);
      completeRef.current();
    }, holdMs);
  }

  function stop() {
    if (startedAt.current === null) return;
    clearTimers();
    startedAt.current = null;
    setHolding(false);
    setProgress(0);
    onCancel?.();
  }

  return (
    <button
      type="button"
      className={`sm-button sm-button--danger sm-hold${holding ? ' sm-hold--holding' : ''}`}
      data-slot="emergencia"
      data-progress={Math.round(progress * 100)}
      disabled={disabled}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          // jsdom o navegadores sin captura.
        }
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
          event.preventDefault();
          start();
        }
      }}
      onKeyUp={(event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === ' ' || event.key === 'Enter') stop();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <svg className="sm-hold__ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="sm-hold__track" cx="50" cy="50" r="44" />
        <circle
          className="sm-hold__fill"
          cx="50"
          cy="50"
          r="44"
          strokeDasharray={RING}
          strokeDashoffset={RING * (1 - progress)}
        />
        <text x="50" y="62" textAnchor="middle">
          ✕
        </text>
      </svg>
      <span>{EMERGENCY_HOLD_LABEL}</span>
      <span className="sm-visually-hidden">. {EMERGENCY_HOLD_HINT}</span>
    </button>
  );
}
