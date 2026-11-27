import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MicIndicator } from '../components/MicIndicator';
import { PinKeypad } from '../components/PinKeypad';
import { buildGreeting } from '../greeting';
import { formatCountdown } from '../P01Login';

afterEach(cleanup);

// Vitest no procesa CSS en jsdom: se leen los archivos fuente.
const operarioCss = readFileSync(resolve(__dirname, '../operario.css'), 'utf8');
const tokensCss = readFileSync(resolve(__dirname, '../../../design-system/tokens.css'), 'utf8');

function cssBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
}

describe('PinKeypad (RNF-01)', () => {
  it('cada tecla usa la clase y el token táctil de ≥ 76 px, separadas ≥ 32 px', () => {
    render(<PinKeypad onDigit={() => {}} onDelete={() => {}} onSubmit={() => {}} />);
    const keys = screen.getAllByRole('button');
    expect(keys).toHaveLength(12);
    for (const key of keys) {
      expect(key.classList.contains('sm-keypad__key')).toBe(true);
      expect(key.getAttribute('data-touch')).toBe('76');
    }
    const keyCss = cssBlock(operarioCss, '.sm-keypad__key');
    expect(keyCss).toContain('min-width: var(--touch-min)');
    expect(keyCss).toContain('min-height: var(--touch-min)');
    expect(cssBlock(operarioCss, '.sm-keypad')).toContain('gap: var(--touch-gap)');
    expect(tokensCss).toMatch(/--touch-min:\s*76px/);
    expect(tokensCss).toMatch(/--touch-gap:\s*32px/);
  });

  it('acepta dígitos, borrar y teclado físico', () => {
    const onDigit = vi.fn();
    const onDelete = vi.fn();
    render(<PinKeypad onDigit={onDigit} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar el último dígito' }));
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(onDigit.mock.calls).toEqual([['7'], ['3']]);
    expect(onDelete).toHaveBeenCalledTimes(2);
  });
});

describe('MicIndicator', () => {
  it('se anuncia con texto e ícono, no solo con color', () => {
    const { rerender } = render(<MicIndicator active />);
    expect(screen.getByRole('status').textContent).toContain('Micrófono activo');
    expect(screen.getByRole('status').getAttribute('data-mic')).toBe('on');
    rerender(<MicIndicator active={false} />);
    expect(screen.getByRole('status').textContent).toContain('Micrófono apagado');
    rerender(<MicIndicator active={false} hideWhenOff />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('utilidades de P01', () => {
  it('arma el saludo con el primer nombre, el turno y la zona', () => {
    const sala = {
      id: 'r',
      slug: 'zona-3-dia',
      zonaId: 'z3',
      zonaNombre: 'Zona 3',
      turnoId: 't',
      turnoNombre: 'día',
    };
    expect(buildGreeting({ nombre: 'Juan Quispe' }, sala)).toBe('Hola Juan, turno día, zona 3.');
    expect(buildGreeting({ nombre: 'Carlos Mendoza' }, null)).toBe(
      'Hola Carlos, ya puedes empezar.',
    );
  });

  it('formatea la cuenta regresiva', () => {
    expect(formatCountdown(60)).toBe('1:00');
    expect(formatCountdown(9.2)).toBe('0:10');
    expect(formatCountdown(-3)).toBe('0:00');
  });
});
