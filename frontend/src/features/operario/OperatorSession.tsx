import type { ReactNode } from 'react';
import { RequireSession } from '../../app/session';
import { dismissRecognitionToast, useRecognitionToast } from './recognitionLive';
import { useOperatorAcks } from './useOperatorAcks';
import './recognition.css';

/** Mantiene el tiempo real del operario y muestra el aviso de reconocimiento. */
function OperatorLive() {
  useOperatorAcks();
  const current = useRecognitionToast((s) => s.current);
  if (!current) return null;
  return (
    <div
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
