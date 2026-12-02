import { useEffect, useRef, useState } from 'react';
import { MAX_CAPTURE_MS } from '../../core/voice';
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

  const [seconds, setSeconds] = useState(0);
  const textRef = useRef<HTMLParagraphElement>(null);

  // Siempre a la vista lo último que se dijo.
  useEffect(() => {
    const text = textRef.current;
    if (text) text.scrollTop = text.scrollHeight;
  }, [transcript]);

  // Cuánto lleva abierto el micrófono: se cierra solo al llegar al máximo.
  useEffect(() => {
    if (mode !== 'escuchando') return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [mode]);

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
      {mode === 'escuchando' ? (
        // Fuera de la región en vivo: el lector de pantalla no debe leer cada segundo.
        <span className="sm-p03__timer" aria-hidden="true">
          {seconds} / {MAX_CAPTURE_MS / 1000} s
        </span>
      ) : null}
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
        <p ref={textRef} className="sm-p03__transcript" aria-label="Transcripción">
          {transcript}
        </p>
      ) : null}
      {slow ? <p className="sm-p03__slow">{STILL_PROCESSING_LABEL}</p> : null}
    </div>
  );
}
