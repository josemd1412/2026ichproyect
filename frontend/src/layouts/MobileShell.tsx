import type { ReactNode } from 'react';
import { PendingReports } from '../core/offline';
import { NetworkStatus } from './NetworkStatus';
import './layouts.css';

export interface MobileShellProps {
  children: ReactNode;
  zone: string | null;
  shift: string | null;
  /** Oculta la cabecera para pantallas a pantalla completa (semáforo, emergencia). */
  fullScreen?: boolean;
}

/**
 * Interfaz celular (prioritaria, 360–430 px): una sola columna, cabecera con zona, turno y
 * estado de red, y el resto de la pantalla para el contenido.
 */
export function MobileShell({ children, zone, shift, fullScreen = false }: MobileShellProps) {
  return (
    <div className="sm-shell sm-shell--mobile" data-shell="mobile">
      {fullScreen ? null : (
        <header className="sm-shell__header">
          {/* Antes de iniciar turno no hay contexto que mostrar. */}
          {zone || shift ? (
            <dl className="sm-shell__context">
              <div>
                <dt>Zona</dt>
                <dd>{zone ?? 'Sin asignar'}</dd>
              </div>
              <div>
                <dt>Turno</dt>
                <dd>{shift ?? 'Sin iniciar'}</dd>
              </div>
            </dl>
          ) : null}
          <NetworkStatus />
          <PendingReports />
        </header>
      )}
      <main className={`sm-shell__main${fullScreen ? ' sm-shell__main--full' : ''}`} id="contenido">
        {children}
      </main>
    </div>
  );
}
