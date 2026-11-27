import { cleanup, render, screen, act } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { ThemeProvider, useTheme } from './ThemeProvider';
import { TEXT_BACKGROUND_PAIRS, THEMES, THEME_NAMES } from './themes';
import { Button } from './Button';

afterEach(cleanup);

describe('contraste WCAG (RNF-03: ≥ 7:1)', () => {
  it('calcula la razón de contraste conocida', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });

  for (const name of THEME_NAMES) {
    describe(`tema ${name}`, () => {
      for (const [fg, bg] of TEXT_BACKGROUND_PAIRS) {
        it(`${fg} sobre ${bg} ≥ 7:1`, () => {
          const ratio = contrastRatio(THEMES[name][fg], THEMES[name][bg]);
          expect(
            ratio,
            `${THEMES[name][fg]} / ${THEMES[name][bg]} = ${ratio.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(7);
        });
      }
    });
  }

  it('sol directo no usa grises intermedios', () => {
    const allowed = new Set(['#000000', '#FFFFFF']);
    const { bg, surface, text, textMuted, border } = THEMES.sol;
    for (const color of [bg, surface, text, textMuted, border]) {
      expect(allowed.has(color.toUpperCase())).toBe(true);
    }
  });
});

describe('ThemeProvider', () => {
  function ThemeSwitcher() {
    const { theme, setTheme } = useTheme();
    return <Button onClick={() => setTheme('sol')}>Tema actual {theme}</Button>;
  }

  it('aplica el tema oscuro por defecto y permite cambiarlo', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>,
    );
    const root = document.documentElement;
    expect(root.dataset.theme).toBe('oscuro');
    expect(root.style.getPropertyValue('--color-bg')).toBe(THEMES.oscuro.bg);

    act(() => screen.getByRole('button').click());
    expect(root.dataset.theme).toBe('sol');
    expect(root.style.getPropertyValue('--color-text-muted')).toBe(THEMES.sol.textMuted);
  });
});
