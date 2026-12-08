import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Consents } from '@safemine/shared';
import { Button } from '../../design-system';
import { acceptConsents, useSessionStore } from '../../core/store';
import { Logo } from '../../design-system/Logo';
import './operario.css';

interface ConsentOption {
  key: keyof Consents;
  label: string;
  detail: string;
}

/** Los tres permisos, por separado (guía de voz §9; Ley N.° 29733; RNF-09). */
export const CONSENT_OPTIONS: readonly ConsentOption[] = [
  {
    key: 'voz',
    label: 'Usar mi voz para reportar',
    detail:
      'El micrófono se abre cuando tocas el botón y se cierra al tocarlo otra vez. Se guarda el texto, nunca el audio. Sin este permiso puedes usar los botones.',
  },
  {
    key: 'emociones',
    label: 'Adaptar el tono a cómo me siento',
    detail:
      'Si te noto con prisa o preocupado, respondo más breve y calmado. Puedes borrar este registro en tu perfil.',
  },
  {
    key: 'vocabulario',
    label: 'Aprender las palabras de mi área',
    detail:
      'Recuerdo tus correcciones (por ejemplo, "chute" o "shotcrete") para entenderte mejor. Puedes verlas y borrarlas en tu perfil.',
  },
];

/**
 * P00 – Consentimiento y bienvenida (solo en el primer uso; HU-01 criterio 1, RNF-09). 📱
 *
 * Explica qué hace la app, que el asistente es una IA y que el audio no se guarda. Cada permiso
 * se elige por separado (por defecto, ninguno) y se guarda en el perfil: de inmediato si hay
 * sesión, o al iniciar el turno si todavía no la hay.
 */
export function ConsentScreen() {
  const saved = useSessionStore((s) => s.profile?.consentimientos ?? s.pendingConsents);
  const [choices, setChoices] = useState<Consents>(
    () => saved ?? { voz: false, emociones: false, vocabulario: false },
  );
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function accept() {
    setBusy(true);
    try {
      await acceptConsents(choices);
    } catch {
      // Sin conexión: los permisos quedan en este equipo y se guardan en el próximo inicio de turno.
    } finally {
      setBusy(false);
    }
    navigate('/', { replace: true });
  }

  return (
    <section className="sm-page sm-consent" aria-labelledby="titulo-consentimiento">
      <Logo />
      <h1 id="titulo-consentimiento">Bienvenido a SafeMine</h1>

      <ul className="sm-consent__facts">
        <li>Reporta riesgos hablando, sin quitarte los guantes.</li>
        <li>
          Te ayuda un <strong>asistente de inteligencia artificial (IA)</strong>. Sugiere; tú y tu
          supervisor deciden.
        </li>
        <li>
          <strong>No guardamos tu audio.</strong> Solo el texto del reporte.
        </li>
      </ul>

      <fieldset className="sm-consent__choices">
        <legend>Tú decides qué permites</legend>
        {CONSENT_OPTIONS.map((option) => (
          <label key={option.key} className="sm-check">
            <input
              type="checkbox"
              className="sm-check__box"
              checked={choices[option.key]}
              onChange={(e) => setChoices((c) => ({ ...c, [option.key]: e.target.checked }))}
            />
            <span className="sm-check__text">
              <span className="sm-check__label">{option.label}</span>
              <span className="sm-check__detail">{option.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <p className="sm-page__lead">
        Puedes cambiar estos permisos cuando quieras en Mi perfil (Ley N.° 29733 de protección de
        datos personales).
      </p>

      <Button fullWidth onClick={() => void accept()} disabled={busy}>
        Acepto
      </Button>
    </section>
  );
}
