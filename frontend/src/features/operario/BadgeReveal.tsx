import { useEffect } from 'react';
import { pickPhrase } from '../../content/microcopy/catalog';
import { BADGE_NEW_LABEL } from '../../content/microcopy/recognition';
import { rememberShownBadges } from './recognitionLive';
import { getReportFlowDeps } from './reportFlow';
import './recognition.css';

/** Pausa tras el "check" de P05 antes de revelar la insignia (no se pisan las vibraciones). */
export const BADGE_REVEAL_DELAY_MS = 900;

/**
 * Insignia nueva en P05 (HU-13, criterio 2; nivel reflexivo de Norman, informe §8.3).
 *
 * Microanimación sobria: el escudo se dibuja y aparece con un leve ascenso (sin confeti ni
 * rebotes), más una vibración doble y la frase "Nueva insignia: Ojo de halcón." tras el
 * agradecimiento. Respeta `prefers-reduced-motion`.
 */
export function BadgeReveal({ names }: { names: readonly string[] }) {
  const key = names.join('|');

  useEffect(() => {
    if (!key) return;
    const list = key.split('|');
    rememberShownBadges(list);
    const timer = setTimeout(() => {
      const deps = getReportFlowDeps();
      deps.feedback.vibrate('doble');
      const texto = list.map((insignia) => pickPhrase('insigniaNueva', { insignia })).join(' ');
      void deps.output().speak(texto, { interrupt: false });
    }, BADGE_REVEAL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key]);

  if (names.length === 0) return null;

  return (
    <ul className="sm-badges-new" aria-label={BADGE_NEW_LABEL}>
      {names.map((name) => (
        <li key={name} className="sm-badge-new" data-testid="insignia-nueva">
          <svg className="sm-badge-new__shield" viewBox="0 0 48 56" aria-hidden="true">
            <path d="M24 3 L44 10 V26 C44 40 35 49 24 53 C13 49 4 40 4 26 V10 Z" />
            <path className="sm-badge-new__check" d="M15 28 L22 35 L34 21" />
          </svg>
          <span className="sm-badge-new__text">
            <span className="sm-badge-new__label">{BADGE_NEW_LABEL}</span>
            <strong>{name}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}
