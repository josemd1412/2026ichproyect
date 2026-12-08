import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_THEME, THEMES, themeCssVariables } from './themes';
import type { ThemeName } from './themes';

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
  /**
   * Tema inicial. Por ahora es `oscuro`; cuando exista el perfil (FE2, HU-24) se pasará el
   * tema guardado en las preferencias del usuario.
   */
  initialTheme?: ThemeName;
}

/**
 * Aplica el tema en `<html>`: atributo `data-theme`, variables CSS `--color-*` y la meta
 * `theme-color` (color de la barra del navegador en el celular).
 */
export function ThemeProvider({ children, initialTheme = DEFAULT_THEME }: ThemeProviderProps) {
  const [theme, setTheme] = useState<ThemeName>(initialTheme);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    for (const [name, value] of Object.entries(themeCssVariables(theme))) {
      root.style.setProperty(name, value);
    }
    root.style.colorScheme = theme === 'oscuro' ? 'dark' : 'light';
    document
      .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.setAttribute('content', THEMES[theme].header);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme debe usarse dentro de <ThemeProvider>.');
  }
  return context;
}
