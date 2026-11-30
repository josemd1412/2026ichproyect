import { Suspense } from 'react';
import type { ReactNode } from 'react';
import './lazy.css';

/**
 * Límite de carga diferida (EVF.5, hallazgo EVF-05). Las pantallas que el operario no usa (H01 y
 * la vista 💻 del supervisor) se importan con `React.lazy` y viven en su propio *chunk*. Mientras
 * llega, se muestra un aviso breve con `role="status"` y `aria-busy`, que los lectores de pantalla
 * anuncian sin robar el foco.
 */
export function ScreenLoading({ label = 'Cargando la pantalla…' }: { label?: string }) {
  return (
    <div className="sm-lazy" role="status" aria-live="polite" aria-busy="true">
      <span className="sm-lazy__dot" aria-hidden="true" />
      <p className="sm-lazy__text">{label}</p>
    </div>
  );
}

/** `Suspense` con el indicador `ScreenLoading` como respaldo. */
export function LazyBoundary({ children, label }: { children: ReactNode; label?: string }) {
  return <Suspense fallback={<ScreenLoading label={label} />}>{children}</Suspense>;
}
