import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Button } from '../../design-system';
import { ApiRequestError, toFriendlyMessage } from '../../core/api';
import { loginWithPin, loginWithQr, useSessionStore } from '../../core/store';
import { getSpeechOutput } from '../../core/voice';
import type { AuthResponse } from '@safemine/shared';
import { CONSENT_PATH, useSession } from '../../app/session';
import { PinKeypad } from './components/PinKeypad';
import { QrScanner } from './components/QrScanner';
import { buildGreeting } from './greeting';
import { Logo } from '../../design-system/Logo';
import './operario.css';

const PIN_LENGTH = 4;
const CODE_PREFIXES = ['OP', 'SUP', 'HSE', 'BRI'] as const;

/** 75 → "1:15". */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function splitCode(code: string): { prefix: string; digits: string } {
  const match = /^([A-Z]*)(.*)$/.exec(code) ?? [code, '', code];
  return { prefix: match[1] ?? '', digits: match[2] ?? '' };
}

/** Estado de navegación de P01: origen protegido y, al cerrar sesión, el resumen del turno. */
export interface LoginLocationState {
  from?: string;
  shiftSummary?: string | null;
}

/**
 * P01 – Inicio de turno (RF-01, HU-01; informe §10.1). 📱 💻
 *
 * Código de fotocheck + PIN de 4 dígitos con un teclado numérico gigante propio, o el QR del
 * fotocheck. Los mensajes son amables (sin "error"), muestran los intentos restantes y, tras
 * 3 fallos, la cuenta regresiva de la pausa con la oferta de QR. Al entrar saluda por voz
 * ("Hola Juan, turno día, zona 3."), respetando el modo silencio, y lleva al inicio del rol.
 */
export function LoginScreen() {
  const { isAuthenticated } = useSession();
  const consentAccepted = useSessionStore((s) => s.consentAccepted);
  const lastUserCode = useSessionStore((s) => s.lastUserCode);
  const endedReason = useSessionStore((s) => s.endedReason);
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;
  const from = locationState?.from;

  const [code, setCode] = useState(lastUserCode ?? '');
  const [step, setStep] = useState<'codigo' | 'pin'>(lastUserCode ? 'pin' : 'codigo');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [offerQr, setOfferQr] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (lockUntil === null) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockUntil) {
        setLockUntil(null);
        setMessage('Ya puedes volver a intentar con tu PIN.');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockUntil]);

  if (!consentAccepted) return <Navigate to={CONSENT_PATH} replace />;
  if (isAuthenticated) return <Navigate to={from ?? '/'} replace />;

  const locked = lockUntil !== null && lockUntil > now;
  const secondsLeft = locked ? (lockUntil - now) / 1000 : 0;

  function greet(auth: AuthResponse) {
    // `speak` respeta el modo silencio: en silencio solo emite el texto para la pantalla.
    void getSpeechOutput().speak(buildGreeting(auth.user, auth.sala));
  }

  function handleFailure(failure: unknown) {
    if (failure instanceof ApiRequestError) {
      if (failure.code === 'pin_en_pausa') {
        const seconds = failure.detailNumber('segundosRestantes') ?? 60;
        const t = Date.now();
        setNow(t);
        setLockUntil(t + seconds * 1000);
        setOfferQr(true);
        setMessage(failure.mensaje);
        return;
      }
      if (failure.detailFlag('ofrecerQr')) setOfferQr(true);
    }
    setMessage(toFriendlyMessage(failure));
  }

  async function submitPin(value: string) {
    setBusy(true);
    setMessage(null);
    try {
      greet(await loginWithPin(code, value));
    } catch (failure) {
      setPin('');
      handleFailure(failure);
    } finally {
      setBusy(false);
    }
  }

  async function submitQr(token: string) {
    setBusy(true);
    setMessage(null);
    try {
      greet(await loginWithQr(token));
    } catch (failure) {
      handleFailure(failure);
    } finally {
      setBusy(false);
    }
  }

  function onDigit(digit: string) {
    if (busy) return;
    if (step === 'codigo') {
      setCode((c) => (c + digit).slice(0, 12));
      return;
    }
    if (pin.length >= PIN_LENGTH) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === PIN_LENGTH) void submitPin(next);
  }

  function onDelete() {
    if (step === 'codigo') setCode((c) => c.slice(0, -1));
    else setPin((p) => p.slice(0, -1));
  }

  const codeReady = code.trim().length >= 3;
  const { prefix } = splitCode(code);

  return (
    <section className="sm-page sm-login" aria-labelledby="titulo-ingreso">
      <Logo />
      <h1 id="titulo-ingreso">Inicio de turno</h1>

      {/* FE7: resumen del turno leído al cerrar sesión, también como texto (RNF-02). */}
      {locationState?.shiftSummary ? (
        <p className="sm-notice sm-notice--quiet" role="status" data-testid="resumen-turno">
          {locationState.shiftSummary}
        </p>
      ) : null}

      {endedReason === 'expired' ? (
        <p className="sm-notice" role="status">
          Tu sesión terminó. Vuelve a ingresar para seguir reportando.
        </p>
      ) : null}

      {message || locked ? (
        <div className="sm-notice" role="alert" aria-live="assertive">
          {message ? <p>{message}</p> : null}
          {locked ? (
            <p className="sm-notice__countdown">
              Podrás usar tu PIN otra vez en{' '}
              <strong data-testid="cuenta-regresiva">{formatCountdown(secondsLeft)}</strong>.
            </p>
          ) : null}
        </div>
      ) : null}

      {showQr ? (
        <QrScanner onToken={(t) => void submitQr(t)} onClose={() => setShowQr(false)} busy={busy} />
      ) : (
        <>
          {step === 'codigo' ? (
            <>
              <label className="sm-field">
                <span className="sm-field__label">Código de tu fotocheck</span>
                <input
                  className="sm-field__input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
                  autoComplete="username"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="OP001"
                />
              </label>
              <div className="sm-login__prefixes" role="group" aria-label="Inicio del código">
                {CODE_PREFIXES.map((p) => (
                  <Button
                    key={p}
                    variant={prefix === p ? 'primary' : 'secondary'}
                    aria-pressed={prefix === p}
                    onClick={() => setCode(p)}
                  >
                    {p}
                  </Button>
                ))}
              </div>
              <p className="sm-page__lead">Toca las letras de tu código y marca los números.</p>
            </>
          ) : (
            <>
              <div className="sm-login__code">
                <span>
                  Código <strong>{code}</strong>
                </span>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStep('codigo');
                    setCode('');
                    setPin('');
                  }}
                >
                  Cambiar
                </Button>
              </div>
              <div
                className="sm-pin"
                role="img"
                aria-label={`PIN: ${pin.length} de ${PIN_LENGTH} dígitos`}
              >
                {Array.from({ length: PIN_LENGTH }, (_, i) => (
                  <span
                    key={i}
                    className={`sm-pin__dot${i < pin.length ? ' sm-pin__dot--filled' : ''}`}
                    aria-hidden="true"
                  >
                    {i < pin.length ? '●' : '○'}
                  </span>
                ))}
              </div>
              <p className="sm-page__lead">Marca tu PIN de 4 dígitos.</p>
            </>
          )}

          <PinKeypad
            onDigit={onDigit}
            onDelete={onDelete}
            onSubmit={step === 'codigo' ? () => setStep('pin') : () => void submitPin(pin)}
            submitLabel={step === 'codigo' ? 'Seguir' : 'Ingresar'}
            submitDisabled={step === 'codigo' ? !codeReady : pin.length < PIN_LENGTH}
            disabled={busy || (step === 'pin' && locked)}
          />

          {busy ? (
            <p className="sm-page__lead" role="status">
              Ingresando…
            </p>
          ) : null}

          <Button
            variant={offerQr ? 'primary' : 'secondary'}
            fullWidth
            icon="▣"
            onClick={() => setShowQr(true)}
          >
            Escanear QR
          </Button>
        </>
      )}
    </section>
  );
}
