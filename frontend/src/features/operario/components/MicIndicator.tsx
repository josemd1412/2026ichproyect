import { Icon, ICONS } from '../../../design-system/Icon';
import '../operario.css';

export interface MicIndicatorProps {
  /** `true` mientras el micrófono está capturando audio. */
  active: boolean;
  /** Texto cuando está activo. Por defecto "Micrófono activo". */
  label?: string;
  /** Si es `true`, no ocupa espacio cuando el micrófono está apagado. */
  hideWhenOff?: boolean;
}

/**
 * Indicador de micrófono activo (guía de voz §9, checklist ético; RNF-09): visible siempre que
 * se captura audio. Combina ícono, forma (punto que pulsa), texto y anuncio para lectores de
 * pantalla, así que no depende solo del color (daltonismo, RNF-02).
 */
export function MicIndicator({
  active,
  label = 'Micrófono activo',
  hideWhenOff = false,
}: MicIndicatorProps) {
  if (!active && hideWhenOff) return null;
  return (
    <div
      className={`sm-mic${active ? ' sm-mic--on' : ''}`}
      role="status"
      aria-live="polite"
      data-mic={active ? 'on' : 'off'}
    >
      <span className="sm-mic__icon" aria-hidden="true">
        <Icon src={active ? ICONS.micFill : ICONS.mic} />
      </span>
      {active ? <span className="sm-mic__dot" aria-hidden="true" /> : null}
      <span className="sm-mic__label">{active ? label : 'Micrófono apagado'}</span>
    </div>
  );
}
