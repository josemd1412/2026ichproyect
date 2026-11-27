import { useEffect } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)];
}

/**
 * Atrapa el foco dentro del diálogo bloqueante (S02, `role="alertdialog"`) mientras `active`
 * sea `true` (WCAG 2.2: 2.1.2 y 2.4.3). El resto de la pantalla del supervisor ya queda inerte,
 * pero la cabecera y la navegación del shell no: Tab y Mayús+Tab dan la vuelta dentro del
 * diálogo, y si el foco sale (clic o lector de pantalla) vuelve a su primer control.
 * Esc no cierra la alerta roja: solo "Recibido" la cierra (HU-15 criterio 2).
 */
export function useBlockingFocusTrap(active: boolean, selector = '[role="alertdialog"]'): void {
  useEffect(() => {
    if (!active) return;
    const dialog = () => document.querySelector<HTMLElement>(selector);

    const onFocusIn = (event: FocusEvent) => {
      const el = dialog();
      if (!el || el.contains(event.target as Node)) return;
      (focusables(el)[0] ?? el).focus();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const el = dialog();
      if (!el) return;
      const items = focusables(el);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const current = document.activeElement;
      const inside = current instanceof Node && el.contains(current);
      if (event.shiftKey && (!inside || current === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || current === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [active, selector]);
}
