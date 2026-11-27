import type { ReactNode } from 'react';
import { NetworkStatus } from './NetworkStatus';
import './layouts.css';

export interface DesktopShellProps {
  children: ReactNode;
  /** Etiqueta del rol visible en la cabecera. */
  roleLabel: string;
  zone: string | null;
  shift: string | null;
  /** Navegación lateral (columna izquierda). */
  nav?: ReactNode;
  /** Panel complementario (columna derecha), p. ej. detalle o filtros. */
  aside?: ReactNode;
}

/**
 * Interfaz desktop (≥ 1280 px) para el supervisor en la caseta y el ingeniero HSE:
 * cabecera y varias columnas (navegación | contenido | panel opcional).
 */
export function DesktopShell({ children, roleLabel, zone, shift, nav, aside }: DesktopShellProps) {
  return (
    <div className="sm-shell sm-shell--desktop" data-shell="desktop">
      <a className="sm-skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="sm-shell__header">
        <p className="sm-shell__brand">SafeMine</p>
        <dl className="sm-shell__context">
          <div>
            <dt>Perfil</dt>
            <dd>{roleLabel}</dd>
          </div>
          <div>
            <dt>Zona</dt>
            <dd>{zone ?? 'Todas'}</dd>
          </div>
          <div>
            <dt>Turno</dt>
            <dd>{shift ?? 'Sin iniciar'}</dd>
          </div>
        </dl>
        <NetworkStatus />
      </header>
      <div className={`sm-shell__columns${aside ? ' sm-shell__columns--with-aside' : ''}`}>
        {nav ? (
          <nav className="sm-shell__nav" aria-label="Navegación principal">
            {nav}
          </nav>
        ) : null}
        <main className="sm-shell__main" id="contenido" tabIndex={-1}>
          {children}
        </main>
        {aside ? <aside className="sm-shell__aside">{aside}</aside> : null}
      </div>
    </div>
  );
}
