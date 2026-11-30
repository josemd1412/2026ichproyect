import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { RequireSession } from '../../app/session';
import { dismissRecognitionToast, useRecognitionToast } from './recognitionLive';
import { useOperatorAcks } from './useOperatorAcks';
import './recognition.css';

/** Variable CSS con el alto del aviso: la página reserva ese espacio abajo para no taparse. */
const TOAST_RESERVE_VAR = '--sm-toast-reserve';

/**
 * Mantiene el tiempo real del operario y muestra el aviso de reconocimiento.
 *
 * IT0: el aviso va abajo (sobre la zona segura) y no arriba, para no tapar la cabecera ni el
 * check de P05. Mientras está visible, la página reserva su alto al final para que el contenido
 * y el botón de hablar se puedan llevar por encima del aviso.
 */
function OperatorLive() {
  useOperatorAcks();
  const current = useRecognitionToast((s) => s.current);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const height = ref.current?.offsetHeight ?? 0;
    if (current && height > 0) root.style.setProperty(TOAST_RESERVE_VAR, `${height}px`);
    else root.style.removeProperty(TOAST_RESERVE_VAR);
    return () => {
      root.style.removeProperty(TOAST_RESERVE_VAR);
    };
  }, [current]);

  if (!current) return null;
  return (
    <div
      ref={ref}
      className="sm-recognition-toast"
      role="status"
      aria-live="polite"
      data-testid="reconocimiento"
    >
      <span className="sm-recognition-toast__mark" aria-hidden="true">
        ★
      </span>
      <p>{current.texto}</p>
      <button
        type="button"
        className="sm-recognition-toast__close"
        aria-label="Cerrar aviso"
        onClick={dismissRecognitionToast}
      >
        ✕
      </button>
    </div>
  );
}

/**
 * Envoltura de las pantallas del operario (FE7): exige sesión y, mientras haya una pantalla del
 * operario abierta, mantiene la conexión de tiempo real para los acuses (`report:updated`) y los
 * reconocimientos (`recognition:new`), aunque se pase por P04 o P05.
 */
export function OperatorSession({ children }: { children: ReactNode }) {
  return (
    <RequireSession>
      <OperatorLive />
      {children}
    </RequireSession>
  );
}
