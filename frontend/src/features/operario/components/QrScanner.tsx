import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../design-system';
import '../operario.css';

/** API mínima de `BarcodeDetector` (no está en los tipos de TypeScript del DOM). */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

function getBarcodeDetector(): BarcodeDetectorCtor | null {
  const ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return typeof ctor === 'function' ? ctor : null;
}

/** ¿El navegador puede leer QR con la cámara? */
export function canScanWithCamera(): boolean {
  return (
    getBarcodeDetector() !== null &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

export interface QrScannerProps {
  onToken: (token: string) => void;
  onClose: () => void;
  busy?: boolean;
}

const SCAN_INTERVAL_MS = 300;

/**
 * Ingreso con el QR del fotocheck (RF-01). Si hay `BarcodeDetector` y cámara, la abre y lee el
 * código sola; si no (o si no se da permiso), muestra un campo para pegar o escribir el código.
 */
export function QrScanner({ onToken, onClose, busy = false }: QrScannerProps) {
  const [mode, setMode] = useState<'camera' | 'manual'>(() =>
    canScanWithCamera() ? 'camera' : 'manual',
  );
  const [manual, setManual] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (mode !== 'camera') return;
    const Detector = getBarcodeDetector();
    if (!Detector) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (media) => {
        if (cancelled) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = media;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        await video.play().catch(() => undefined);
        const detector = new Detector({ formats: ['qr_code'] });
        timer = setInterval(() => {
          detector
            .detect(video)
            .then((codes) => {
              const value = codes[0]?.rawValue?.trim();
              if (value && !cancelled) {
                cancelled = true;
                if (timer) clearInterval(timer);
                onTokenRef.current(value);
              }
            })
            .catch(() => undefined);
        }, SCAN_INTERVAL_MS);
      })
      .catch(() => {
        if (cancelled) return;
        setNotice('No pudimos abrir la cámara. Puedes escribir o pegar el código del QR.');
        setMode('manual');
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [mode]);

  return (
    <section className="sm-qr" aria-labelledby="titulo-qr">
      <h2 id="titulo-qr">Ingresar con QR</h2>
      {mode === 'camera' ? (
        <>
          <p className="sm-page__lead">Acerca el QR de tu fotocheck a la cámara.</p>
          <video
            ref={videoRef}
            className="sm-qr__video"
            muted
            playsInline
            aria-label="Vista de la cámara"
          />
          <Button variant="secondary" fullWidth onClick={() => setMode('manual')}>
            Escribir el código
          </Button>
        </>
      ) : (
        <form
          className="sm-qr__manual"
          onSubmit={(event) => {
            event.preventDefault();
            if (manual.trim()) onToken(manual.trim());
          }}
        >
          {notice ? <p className="sm-page__lead">{notice}</p> : null}
          <label className="sm-field">
            <span className="sm-field__label">Código del QR</span>
            <input
              className="sm-field__input"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </label>
          <Button type="submit" fullWidth disabled={busy || manual.trim().length === 0}>
            Ingresar con QR
          </Button>
        </form>
      )}
      <Button variant="secondary" fullWidth onClick={onClose}>
        Volver al PIN
      </Button>
    </section>
  );
}
