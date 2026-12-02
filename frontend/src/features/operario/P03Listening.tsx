import { useEffect, useState } from 'react';
import { LISTENING_LABEL, PROCESSING_LABEL, STILL_PROCESSING_LABEL } from './reportCopy';
import './report.css';

/** Tras este tiempo procesando se agrega un aviso sobrio (el triage con Ollama tarda hasta 15 s). */
export const SLOW_PROCESSING_MS = 5000;

export interface ListeningViewProps {
  mode: 'escuchando' | 'procesando';
  /** Transcripción parcial en vivo (escuchando) o lo que se dijo (procesando). */
  transcript: string;
}

/**
 * P03 – Escuchando / procesando (HU-02 criterios 1–3; informe §10.1). 📱
 *
 * Se muestra dentro de P02, sobre el mismo botón, porque el operario lo toca de nuevo para terminar: cambiar
 * de ruta desmontaría el botón y cortaría la captura. El borde pulsante lo pone P02.
 */
export function ListeningView({ mode, transcript }: ListeningViewProps) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (mode !== 'procesando') {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_PROCESSING_MS);
    return () => clearTimeout(timer);
  }, [mode]);

  return (
    <div className={`sm-p03 sm-p03--${mode}`} data-screen="P03">
      <p className="sm-p03__state" role="status" aria-live="polite">
        {mode === 'escuchando' ? (
          <>
            <span className="sm-p03__wave" aria-hidden="true">
              ●
            </span>{' '}
            {LISTENING_LABEL}
          </>
        ) : (
          <>
            <span className="sm-p03__dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>{' '}
            {PROCESSING_LABEL}
          </>
        )}
      </p>
      {transcript ? (
        <p className="sm-p03__transcript" aria-label="Transcripción">
          {transcript}
        </p>
      ) : null}
      {slow ? <p className="sm-p03__slow">{STILL_PROCESSING_LABEL}</p> : null}
    </div>
  );
}
