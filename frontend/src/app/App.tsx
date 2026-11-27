import { ThemeProvider } from '../design-system';
import { AppRouter } from './router';
import { SessionProvider } from './session';

/** Raíz de la PWA: proveedores globales (tema, sesión) y router. */
export function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <AppRouter />
      </SessionProvider>
    </ThemeProvider>
  );
}
