import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusShape } from './StatusShape';
import type { RiskStatus } from './StatusShape';

afterEach(cleanup);

describe('StatusShape', () => {
  it.each<[RiskStatus, string, string, string, RegExp]>([
    ['controlado', 'circle', '✓', 'CONTROLADO', /controlado.*círculo/i],
    ['precaucion', 'triangle', '!', 'PRECAUCIÓN', /precaución.*triángulo/i],
    ['peligro', 'octagon', '✕', 'PELIGRO', /peligro.*octágono/i],
  ])('%s: forma %s, símbolo %s y texto %s', (status, shape, glyph, label, aria) => {
    render(<StatusShape status={status} size="full" />);
    const el = screen.getByRole('img', { name: aria });
    expect(el.getAttribute('data-shape')).toBe(shape);
    expect(el.querySelector('svg path')).not.toBeNull();
    expect(el.querySelector('svg text')?.textContent).toBe(glyph);
    expect(screen.getByText(label)).toBeTruthy();
    expect(el.className).toContain(`sm-status--${status}`);
  });

  it('cada estado tiene una forma distinta (no depende solo del color)', () => {
    const { container } = render(
      <>
        <StatusShape status="controlado" />
        <StatusShape status="precaucion" />
        <StatusShape status="peligro" />
      </>,
    );
    const shapes = [...container.querySelectorAll('[data-shape]')].map((el) =>
      el.getAttribute('data-shape'),
    );
    expect(new Set(shapes).size).toBe(3);
  });
});
