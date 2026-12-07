import type { ReactNode } from 'react';
import { PendingReports } from '../core/offline';
import { MobileMenu } from './MobileMenu';
import { NetworkStatus } from './NetworkStatus';
import './layouts.css';

export interface MobileShellProps {
  children: ReactNode;
  zone: string | null;
  shift: string | null;
  /** Oculta la cabecera para pantallas a pantalla completa (semáforo, emergencia). */
  fullScreen?: boolean;
  /** Con sesión iniciada: muestra el menú. */
  signedIn?: boolean;
  /** El menú incluye "Mis reportes" (solo el operario). */
  showReports?: boolean;
}

/**
 * Interfaz celular (prioritaria, 360–430 px): una sola columna, cabecera con zona, turno y
 * estado de red, y el resto de la pantalla para el contenido.
 */
export function MobileShell({
  children,
  zone,
  shift,
  fullScreen = false,
  signedIn = false,
  showReports = false,
}: MobileShellProps) {
  return (
    <div className="sm-shell sm-shell--mobile" data-shell="mobile">
      {fullScreen ? null : (
        <header className="sm-shell__header">
          {/* Izquierda: menú y red. Derecha: zona y turno. */}
          {signedIn ? <MobileMenu showReports={showReports} /> : null}
          <NetworkStatus />
          <PendingReports />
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
        </header>
      )}
      <main className={`sm-shell__main${fullScreen ? ' sm-shell__main--full' : ''}`} id="contenido">
        {children}
      </main>
    </div>
  );
}
