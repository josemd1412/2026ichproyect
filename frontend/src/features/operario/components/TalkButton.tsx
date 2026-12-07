import type { PushToTalkBindings, PushToTalkState } from '../../../core/voice';
import { Icon, ICONS } from '../../../design-system/Icon';
import { PROCESSING_LABEL, STOP_LABEL, TALK_LABEL } from '../reportCopy';
import '../report.css';

/** Fracción mínima de la pantalla que ocupa el botón principal en P02 (HU-02, informe §2.3). */
export const TALK_BUTTON_MIN_SCREEN = 0.5;

export interface TalkButtonProps {
  state: PushToTalkState;
  bind: PushToTalkBindings;
  /** `hero`: P02, ≥ 50 % de la pantalla. `compact`: P04 y P04b (≥ 20 mm de alto). */
  size?: 'hero' | 'compact';
  /** Procesando el reporte: el botón espera. */
  busy?: boolean;
  /** Acción extra al empezar a hablar (p. ej., cancelar el envío implícito). */
  onPress?: () => void;
}

/**
 * Botón *push-to-talk* "TOCA PARA HABLAR": un toque abre el micrófono y otro lo cierra.
 * El estado se lee en el texto y el ícono, no solo en el color (RNF-02).
 */
export function TalkButton({ state, bind, size = 'hero', busy = false, onPress }: TalkButtonProps) {
  const label =
    state === 'escuchando'
      ? STOP_LABEL
      : state === 'procesando' || busy
        ? PROCESSING_LABEL
        : TALK_LABEL;
  const classes = ['sm-talk', `sm-talk--${size}`, `sm-talk--${busy ? 'procesando' : state}`].join(
    ' ',
  );
  return (
    <button
      type="button"
      className={classes}
      aria-label={state === 'escuchando' ? STOP_LABEL : TALK_LABEL}
      aria-pressed={state === 'escuchando'}
      aria-busy={busy || state === 'procesando'}
      aria-describedby={size === 'hero' ? 'sm-talk-hint' : undefined}
      data-state={busy ? 'procesando' : state}
      // ≥ 50 % del alto de la pantalla en P02 (HU-02 criterio 1); mínimo táctil en todo caso.
      style={
        size === 'hero'
          ? { minHeight: `${TALK_BUTTON_MIN_SCREEN * 100}vh` }
          : { minHeight: 'var(--touch-min)' }
      }
      {...bind}
      onClick={() => {
        if (state === 'inactivo') onPress?.();
        bind.onClick();
      }}
    >
      <span className="sm-talk__icon" aria-hidden="true">
        <Icon src={state === 'escuchando' ? ICONS.micFill : ICONS.mic} />
      </span>
      <span className="sm-talk__label">{label}</span>
    </button>
  );
}
