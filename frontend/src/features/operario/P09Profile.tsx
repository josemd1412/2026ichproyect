import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TTS_RATE_MAX, TTS_RATE_MIN } from '@safemine/shared';
import type { Consents, ProfilePatchRequest } from '@safemine/shared';
import { Button, THEMES, THEME_LABELS, THEME_NAMES } from '../../design-system';
import { Icon, ICONS } from '../../design-system/Icon';
import { toFriendlyMessage } from '../../core/api';
import { savePreferences, useSessionStore } from '../../core/store';
import { clampRate, getSpeechOutput, RATE_STEP } from '../../core/voice';
import { LOGIN_PATH } from '../../app/session';
import type { LoginLocationState } from './P01Login';
import { CONSENT_OPTIONS } from './P00Consent';
import { EmotionsControl, LearnedWords, MyBadges } from './P09Learned';
import { closeShift } from './shiftSummary';
import { Logo } from '../../design-system/Logo';
import './operario.css';

const VOLUME_STEP = 0.1;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

interface SwitchRowProps {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * Interruptor grande con ícono: el estado se distingue por la forma (posición y relleno de la
 * perilla), no solo por color; el lector de pantalla lo anuncia con `aria-checked`.
 */
function SwitchRow({ label, detail, checked, onChange }: SwitchRowProps) {
  return (
    <div className="sm-switch-row">
      <div className="sm-switch-row__text">
        <span className="sm-switch-row__label">{label}</span>
        {detail ? <span className="sm-check__detail">{detail}</span> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="sm-switch"
        onClick={() => onChange(!checked)}
      >
        <Icon src={checked ? ICONS.toggleOn : ICONS.toggleOff} />
      </button>
    </div>
  );
}

interface StepperProps {
  label: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
  canDecrease: boolean;
  canIncrease: boolean;
  decreaseLabel: string;
  increaseLabel: string;
}

/** Botones − / + en vez de un deslizador (más fácil con guantes, RNF-01). */
function Stepper(props: StepperProps) {
  return (
    <div className="sm-stepper" role="group" aria-label={props.label}>
      <span className="sm-stepper__label">{props.label}</span>
      <div className="sm-stepper__controls">
        <Button
          variant="secondary"
          aria-label={props.decreaseLabel}
          disabled={!props.canDecrease}
          onClick={props.onDecrease}
        >
          −
        </Button>
        <output className="sm-stepper__value" aria-live="polite">
          {props.value}
        </output>
        <Button
          variant="secondary"
          aria-label={props.increaseLabel}
          disabled={!props.canIncrease}
          onClick={props.onIncrease}
        >
          +
        </Button>
      </div>
    </div>
  );
}

/**
 * P09 – Perfil y preferencias (RF-02, HU-24; informe §10.1). 📱
 *
 * Cada cambio se aplica al instante (tema con `ThemeProvider`, voz con `SpeechOutput`, a través
 * del *store* de sesión) y se guarda con `PATCH /api/me/profile`. Incluye los consentimientos de
 * P00, "Lo que aprendí de ti", "Mis insignias" y el borrado de emociones (FE7, memoria persistente
 * con control del usuario) y "Cerrar sesión" con el resumen del turno.
 */
export function ProfileScreen() {
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const navigate = useNavigate();
  const [status, setStatus] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  if (!profile) return null;

  async function save(patch: ProfilePatchRequest, done = 'Guardado.') {
    setStatus('Guardando…');
    try {
      await savePreferences(patch);
      setStatus(done);
    } catch (failure) {
      setStatus(
        `Aplicamos el cambio en este equipo, pero no pudimos guardarlo. ${toFriendlyMessage(failure)}`,
      );
    }
  }

  function setConsent(key: keyof Consents, value: boolean) {
    void save({ consentimientos: { [key]: value } });
  }

  const rate = profile.ttsRate;
  const volume = profile.ttsVolume;

  return (
    <section className="sm-page sm-profile" aria-labelledby="titulo-perfil">
      <Logo />
      <h1 id="titulo-perfil">Mi perfil</h1>
      <Button variant="secondary" onClick={() => navigate('/')}>
        Volver
      </Button>
      {user ? <p className="sm-page__lead">{user.nombre}</p> : null}

      <p className="sm-notice sm-notice--quiet" role="status" aria-live="polite">
        {status ?? 'Los cambios se aplican al instante y se guardan en tu perfil.'}
      </p>

      <fieldset>
        <legend>Voz del asistente</legend>
        <Stepper
          label="Velocidad"
          value={`${rate.toFixed(1)}×`}
          canDecrease={rate > TTS_RATE_MIN}
          canIncrease={rate < TTS_RATE_MAX}
          decreaseLabel="Hablar más lento"
          increaseLabel="Hablar más rápido"
          onDecrease={() => void save({ ttsRate: clampRate(rate - RATE_STEP) })}
          onIncrease={() => void save({ ttsRate: clampRate(rate + RATE_STEP) })}
        />
        <Stepper
          label="Volumen"
          value={`${Math.round(volume * 100)} %`}
          canDecrease={volume > 0}
          canIncrease={volume < 1}
          decreaseLabel="Bajar volumen"
          increaseLabel="Subir volumen"
          onDecrease={() => void save({ ttsVolume: Math.max(0, round1(volume - VOLUME_STEP)) })}
          onIncrease={() => void save({ ttsVolume: Math.min(1, round1(volume + VOLUME_STEP)) })}
        />
        <SwitchRow
          label="Modo silencio"
          detail="Solo pantalla y vibración; el asistente no habla."
          checked={profile.modoSilencio}
          onChange={(v) => void save({ modoSilencio: v })}
        />
        <Button
          variant="secondary"
          fullWidth
          onClick={() => void getSpeechOutput().speak('Así sueno ahora. ¿Me entiendes bien?')}
        >
          Probar voz
        </Button>
      </fieldset>

      <fieldset>
        <legend>Tema de la pantalla</legend>
        <div className="sm-theme-options" role="radiogroup" aria-label="Tema de la pantalla">
          {THEME_NAMES.map((t) => {
            const colors = THEMES[t];
            const selected = profile.tema === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`sm-theme-option${selected ? ' sm-theme-option--selected' : ''}`}
                onClick={() => void save({ tema: t })}
              >
                <span
                  className="sm-theme-option__preview"
                  aria-hidden="true"
                  style={{ background: colors.bg, color: colors.text, borderColor: colors.text }}
                >
                  <span style={{ background: colors.accent, color: colors.onAccent }}>Aa</span>
                </span>
                <span className="sm-theme-option__label">
                  {selected ? '✓ ' : ''}
                  {THEME_LABELS[t]}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend>Privacidad</legend>
        <SwitchRow
          label="Reportar como anónimo por defecto"
          detail="Tus compañeros y el supervisor verán “Operario anónimo”."
          checked={profile.anonimoPorDefecto}
          onChange={(v) => void save({ anonimoPorDefecto: v })}
        />
        <SwitchRow
          label="Adaptación emocional"
          detail="Respondo más breve y calmado si te noto con prisa."
          checked={profile.adaptarEmocion}
          onChange={(v) => void save({ adaptarEmocion: v })}
        />
        {CONSENT_OPTIONS.map((option) => (
          <SwitchRow
            key={option.key}
            label={`Permiso: ${option.label.toLowerCase()}`}
            checked={profile.consentimientos[option.key]}
            onChange={(v) => setConsent(option.key, v)}
          />
        ))}
      </fieldset>

      {/* FE7: memoria persistente con control del usuario (HU-11 c. 4, HU-12, HU-13). */}
      <LearnedWords />
      {user?.rol === 'operario' ? (
        <>
          <MyBadges />
          <EmotionsControl profile={profile} />
        </>
      ) : null}

      <Button
        variant="secondary"
        fullWidth
        disabled={closing}
        onClick={() => {
          setClosing(true);
          // FE7: al cerrar sesión se lee el resumen del turno si hay datos (HU-13, criterio 3).
          void closeShift().then((shiftSummary) => {
            const state: LoginLocationState = { shiftSummary };
            navigate(LOGIN_PATH, { replace: true, state });
          });
        }}
      >
        {closing ? 'Cerrando sesión…' : 'Cerrar sesión'}
      </Button>
    </section>
  );
}
