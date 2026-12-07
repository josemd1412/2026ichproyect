import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { MobileMenu } from './MobileMenu';

afterEach(cleanup);

const open = (showReports: boolean) => {
  render(
    <MemoryRouter>
      <MobileMenu showReports={showReports} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
};

describe('MobileMenu', () => {
  it('abre el panel con Inicio, Mis reportes y Mi perfil, y se cierra con Escape', () => {
    open(true);
    expect(screen.getByRole('link', { name: 'Inicio' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Mis reportes' }).getAttribute('href')).toBe(
      '/operario/reportes',
    );
    expect(screen.getByRole('link', { name: 'Mi perfil' }).getAttribute('href')).toBe('/perfil');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sin ser operario no ofrece Mis reportes', () => {
    open(false);
    expect(screen.queryByRole('link', { name: 'Mis reportes' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Mi perfil' })).toBeTruthy();
  });
});
