import { useEffect, useRef, useState } from 'react';
import { createSpeechInput, type SpeechInput } from '../../../core/voice';
import { vibrate } from '../../../core/feedback';
import { Button } from '../../../design-system';

interface DictateButtonProps {
  /** Qué se dicta, para el texto del botón ("responsable", "acción"…). */
  label: string;
  onText: (texto: string) => void;
}

/**
 * Dictado por voz de un campo de S03 (asignar por voz o toque). Primer toque abre el micrófono
 * (vibración corta), segundo toque lo cierra y entrega el texto. Si el navegador no tiene
 * reconocimiento de voz, no se muestra: quedan las opciones rápidas por toque.
 */
export function DictateButton({ label, onText }: DictateButtonProps) {
  const [input] = useState<SpeechInput | null>(() => createSpeechInput());
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef(input);

  useEffect(() => () => inputRef.current?.abort(), []);

  if (!input) return null;

  const toggle = async () => {
    setMessage(null);
    if (!listening) {
      try {
        await input.start();
        vibrate('corta');
        setListening(true);
      } catch {
        setMessage('No pudimos abrir el micrófono. Elige una opción con un toque.');
      }
      return;
    }
    setListening(false);
    try {
      const { texto } = await input.stop();
      if (texto.trim()) onText(texto.trim());
      else setMessage('No te escuchamos bien. Inténtalo otra vez o elige una opción.');
    } catch {
      setMessage('No pudimos entender el dictado. Elige una opción con un toque.');
    }
  };

  return (
    <div className="sm-dictate">
      <Button variant="secondary" aria-pressed={listening} onClick={toggle}>
        {listening ? 'Terminar dictado' : `Dictar ${label}`}
      </Button>
      {listening ? <p role="status">Escuchando… toca otra vez al terminar.</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}
