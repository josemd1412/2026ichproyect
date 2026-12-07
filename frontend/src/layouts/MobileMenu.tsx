import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon, ICONS } from '../design-system/Icon';

export interface MobileMenuProps {
  /** "Mis reportes" es solo del operario. */
  showReports: boolean;
}

/** Botón de menú de la cabecera y panel que entra desde la izquierda. */
export function MobileMenu({ showReports }: MobileMenuProps) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Al cambiar de pantalla el menú se cierra.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('a')?.focus();
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="sm-shell__menu"
        aria-label="Abrir menú"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Icon src={ICONS.menu} />
      </button>
      {open ? (
        <div
          className="sm-menu"
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
          }}
        >
          <button
            type="button"
            className="sm-menu__backdrop"
            tabIndex={-1}
            aria-label="Cerrar menú"
            onClick={close}
          />
          <div
            ref={panel}
            className="sm-menu__panel"
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
          >
            <nav className="sm-menu__nav">
              {/* "/" lleva a la pantalla principal de cada rol. */}
              <Link className="sm-menu__item" to="/" onClick={() => setOpen(false)}>
                Inicio
              </Link>
              {showReports ? (
                <Link
                  className="sm-menu__item"
                  to="/operario/reportes"
                  onClick={() => setOpen(false)}
                >
                  Mis reportes
                </Link>
              ) : null}
              <Link className="sm-menu__item" to="/perfil" onClick={() => setOpen(false)}>
                Mi perfil
              </Link>
            </nav>
            <button type="button" className="sm-menu__close" onClick={close}>
              Cerrar
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
