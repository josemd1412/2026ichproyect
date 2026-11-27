import { useEffect, useRef } from 'react';
import '../operario.css';

export interface PinKeypadProps {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  onSubmit?: () => void;
  /** Texto de la tecla de confirmar (p. ej., "Seguir" o "Ingresar"). */
  submitLabel?: string;
  submitDisabled?: boolean;
  disabled?: boolean;
  /** Acepta también las teclas del teclado físico (dígitos, retroceso y Enter). */
  captureKeyboard?: boolean;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/**
 * Teclado numérico gigante propio (HU-01, RNF-01): no depende del teclado del sistema, cada
 * tecla mide al menos `--touch-min` (76 px ≈ 20 mm) y las separa `--touch-gap` (32 px ≈ 8 mm),
 * para usarlo con guantes.
 */
export function PinKeypad({
  onDigit,
  onDelete,
  onSubmit,
  submitLabel = 'Ingresar',
  submitDisabled = false,
  disabled = false,
  captureKeyboard = true,
}: PinKeypadProps) {
  const handlers = useRef({ onDigit, onDelete, onSubmit, disabled, submitDisabled });
  useEffect(() => {
    handlers.current = { onDigit, onDelete, onSubmit, disabled, submitDisabled };
  });

  useEffect(() => {
    if (!captureKeyboard) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const h = handlers.current;
      if (h.disabled) return;
      if (/^\d$/.test(event.key)) h.onDigit(event.key);
      else if (event.key === 'Backspace') h.onDelete();
      else if (event.key === 'Enter' && h.onSubmit && !h.submitDisabled) h.onSubmit();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [captureKeyboard]);

  return (
    <div className="sm-keypad" role="group" aria-label="Teclado numérico">
      {DIGITS.map((d) => (
        <button
          key={d}
          type="button"
          className="sm-keypad__key"
          data-touch="76"
          disabled={disabled}
          onClick={() => onDigit(d)}
        >
          {d}
        </button>
      ))}
      <button
        type="button"
        className="sm-keypad__key sm-keypad__key--aux"
        data-touch="76"
        disabled={disabled}
        onClick={onDelete}
        aria-label="Borrar el último dígito"
      >
        Borrar
      </button>
      <button
        type="button"
        className="sm-keypad__key"
        data-touch="76"
        disabled={disabled}
        onClick={() => onDigit('0')}
      >
        0
      </button>
      {onSubmit ? (
        <button
          type="button"
          className="sm-keypad__key sm-keypad__key--submit"
          data-touch="76"
          disabled={disabled || submitDisabled}
          onClick={onSubmit}
        >
          {submitLabel}
        </button>
      ) : (
        <span aria-hidden="true" />
      )}
    </div>
  );
}
