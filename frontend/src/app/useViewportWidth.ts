import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('resize', onChange);
  window.addEventListener('orientationchange', onChange);
  return () => {
    window.removeEventListener('resize', onChange);
    window.removeEventListener('orientationchange', onChange);
  };
}

function getWidth(): number {
  return window.innerWidth;
}

/** Ancho actual de la ventana; se actualiza al redimensionar o girar el dispositivo. */
export function useViewportWidth(): number {
  return useSyncExternalStore(subscribe, getWidth, () => 0);
}
