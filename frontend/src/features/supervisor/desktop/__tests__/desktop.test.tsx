import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Report } from '@safemine/shared';
import { resetRealtime } from '../../../../core/realtime';
import type { FakeRealtime } from '../../../../core/realtime/testing';
import { resetSessionStore } from '../../../../core/store';
import { resetSupervisorStore } from '../../supervisorStore';
import {
  CHANNEL,
  ROOM_ID,
  installFakeRealtime,
  makeReport,
  mockSupervisorApi,
  renderSupervisor,
  serverEmit,
} from '../../__tests__/helpers';

/**
 * FE8 – S01 completo en desktop (1280 px): HU-17 criterios 1–4, filtros en la URL, alertas en
 * vivo con aria-live, navegación por teclado (WCAG 2.2 AA) y foco atrapado en S02.
 */

let fake: FakeRealtime;

const ZONES = {
  zonas: [
    { id: 'z3', nombre: 'Zona 3', areaId: 'a1' },
    { id: 'z4', nombre: 'Zona 4 – Chancado', areaId: 'a1' },
  ],
  turnos: [],
  supervisor: null,
};

// La vista 💻 se carga con `React.lazy` (EVF.5). Se precarga el módulo para que el tiempo de
// transformación de Vitest no compita con los `findBy*` (la ruta sigue pasando por `lazy`).
beforeAll(async () => {
  await import('../SupervisorDesktop');
});

beforeEach(() => {
  resetSessionStore();
  resetSupervisorStore();
  fake = installFakeRealtime();
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vi.fn(() => true) });
});

afterEach(() => {
  cleanup();
  resetRealtime();
  fake.restore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'vibrate');
});

/** Sala con 4 alertas en 2 zonas y el catálogo de zonas. */
function setup(path = '/supervisor', width = 1280, extra: Report[] = []) {
  const rojo = makeReport({ severidadIA: 'rojo', tipo: 'gas', estado: 'RECIBIDO' });
  const ambar = makeReport({ tipo: 'derrame', creadoEn: '2026-11-26T14:05:00.000Z' });
  const verde = makeReport({
    severidadIA: 'verde',
    tipo: 'epp_faltante',
    zonaId: 'z4',
    creadoEn: '2026-11-26T12:00:00.000Z',
  });
  const ambarZ4 = makeReport({
    tipo: 'caida_objetos',
    zonaId: 'z4',
    estado: 'EN_ATENCION',
    creadoEn: '2026-11-26T13:00:00.000Z',
  });
  const api = mockSupervisorApi([rojo, ambar, verde, ambarZ4, ...extra], (call) =>
    call.method === 'GET' && call.url.startsWith('/api/zones') ? { body: ZONES } : undefined,
  );
  const view = renderSupervisor(path, width);
  return { rojo, ambar, verde, ambarZ4, ...api, ...view };
}

function idsIn(list: HTMLElement): string[] {
  return [...list.querySelectorAll<HTMLElement>('[data-report-id]')].map(
    (el) => el.dataset.reportId!,
  );
}

function card(id: string): HTMLElement {
  const list = screen.getByRole('region', { name: 'Alertas por zona' });
  return list.querySelector<HTMLElement>(`[data-report-id="${id}"]`)!;
}

function visibleIds(): string[] {
  return idsIn(screen.getByRole('region', { name: 'Alertas por zona' }));
}

function roomLoads(calls: { url: string }[]): number {
  return calls.filter((c) => c.url === `/api/rooms/${ROOM_ID}/reports`).length;
}

function key(target: Element, k: string, init: KeyboardEventInit = {}): boolean {
  return fireEvent.keyDown(target, { key: k, ...init });
}

function liveRegion(): HTMLElement {
  return screen.getByRole('status', { name: 'Avisos de alertas nuevas' });
}

describe('FE8 – vista según la interfaz (HU-17 c. 1 y 4)', () => {
  it('a 1280 px: tres zonas (filtros y resumen | alertas por zona | detalle)', async () => {
    const { rojo, ambar, verde, ambarZ4 } = setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    // El catálogo de zonas lo pide la vista diferida: se espera a que lleguen los nombres.
    await screen.findByRole('list', { name: 'Alertas de Zona 4 – Chancado' });

    expect(document.querySelector('[data-shell="desktop"] [data-view="desktop"]')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Alertas del turno' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Filtros' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Resumen del turno' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Alertas por zona' })).toBeTruthy();
    const detail = screen.getByRole('region', { name: 'Detalle del reporte' });
    expect(within(detail).getByText(/Elige una alerta de la lista/)).toBeTruthy();

    // Agrupado por zona (nombres del catálogo), rojo arriba y grupos por su alerta más grave.
    const z3 = screen.getByRole('list', { name: 'Alertas de Zona 3' });
    const z4 = screen.getByRole('list', { name: 'Alertas de Zona 4 – Chancado' });
    expect(idsIn(z3)).toEqual([rojo.id, ambar.id]);
    expect(idsIn(z4)).toEqual([ambarZ4.id, verde.id]);
    expect(visibleIds()).toEqual([rojo.id, ambar.id, ambarZ4.id, verde.id]);
    expect(screen.getByRole('heading', { level: 3, name: /Zona 3 \(2 alertas\)/ })).toBeTruthy();

    // Severidad con forma y texto, no solo color.
    expect(within(card(rojo.id)).getByRole('img', { name: /peligro \(octágono/ })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Alertas de la sala' })).toBeNull();
  });

  it('a 360 px se sigue usando la vista compacta de FE4', async () => {
    const { rojo } = setup('/supervisor', 360);
    const list = await screen.findByRole('list', { name: 'Alertas de la sala' });
    await waitFor(() => expect(idsIn(list)).toHaveLength(4));
    expect(idsIn(list)[0]).toBe(rojo.id);
    expect(document.querySelector('[data-view="desktop"]')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Filtros' })).toBeNull();
  });

  it('a 360 px el detalle sigue siendo la pantalla S03 completa', async () => {
    setup('/supervisor/reporte/r-desconocido', 360);
    await screen.findByRole('heading', { level: 1, name: 'Detalle del reporte' });
    expect(screen.getByRole('link', { name: '← Volver a las alertas' })).toBeTruthy();
    expect(document.querySelector('[data-view="desktop"]')).toBeNull();
  });
});

describe('FE8 – contadores y presencia (HU-17 c. 1)', () => {
  it('cuenta por severidad (abiertas) y por estado, y muestra los operarios conectados', async () => {
    setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });

    const summary = screen.getByRole('region', { name: 'Resumen del turno' });
    const counter = (group: string, label: string) =>
      within(within(summary).getByLabelText(group))
        .getByText(label)
        .closest('div')!
        .querySelector('dd')!.textContent;
    expect(counter('Alertas abiertas por severidad', 'Peligro')).toBe('1');
    expect(counter('Alertas abiertas por severidad', 'Precaución')).toBe('2');
    expect(counter('Alertas abiertas por severidad', 'Controlado')).toBe('1');
    expect(counter('Alertas por estado', 'Nuevo')).toBe('2');
    expect(counter('Alertas por estado', 'Recibido')).toBe('1');
    expect(counter('Alertas por estado', 'En atención')).toBe('1');
    expect(counter('Alertas por estado', 'Cerrado')).toBe('0');
    expect(screen.getByText('Mostrando las 4 alertas')).toBeTruthy();

    const people = screen.getByRole('region', { name: 'En la sala' });
    expect(within(people).getByText('0 operarios conectados')).toBeTruthy();
    serverEmit(fake, 'room:presence', {
      room: CHANNEL,
      usuarios: [
        { userId: 'u-op001', nombre: 'Juan Quispe', rol: 'operario' },
        { userId: 'u-op002', nombre: 'Rubén Flores', rol: 'operario' },
        { userId: 'u-supervisor', nombre: 'Rosa Huamán', rol: 'supervisor' },
      ],
    });
    expect(within(people).getByText('2 operarios conectados')).toBeTruthy();
    expect(within(people).getByText('Rubén Flores')).toBeTruthy();
    expect(within(people).queryByText('Rosa Huamán')).toBeNull();
  });
});

describe('IT0 – resumen del turno sin desbordes en desktop', () => {
  it('renderiza los 3 contadores por severidad con número, forma y texto, en una sola columna', async () => {
    setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    const summary = screen.getByRole('region', { name: 'Resumen del turno' });
    const group = within(summary).getByLabelText('Alertas abiertas por severidad');
    const cards = Array.from(group.querySelectorAll('.sm-counter'));
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.querySelector('dt')!.textContent)).toEqual([
      '✕ Peligro',
      '! Precaución',
      '✓ Controlado',
    ]);
    for (const card of cards) expect(card.querySelector('dd')!.textContent).toMatch(/^\d+$/);

    // Las tarjetas se ajustan al ancho de la columna: una por fila, con minmax(0, 1fr).
    const css = readFileSync(resolve(__dirname, '../desktop.css'), 'utf8');
    const block = css.slice(css.indexOf('.sm-desk__counters {'));
    expect(block.slice(0, block.indexOf('}'))).toContain('grid-template-columns: minmax(0, 1fr)');
  });
});

describe('EVF.6 – severidad al instante en el panel de detalle', () => {
  it('el selector llama a la ruta, confirma y reordena la lista y los contadores', async () => {
    const { ambarZ4, verde, calls } = setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 4 – Chancado' });
    expect(idsIn(screen.getByRole('list', { name: 'Alertas de Zona 4 – Chancado' }))).toEqual([
      ambarZ4.id,
      verde.id,
    ]);

    card(verde.id).focus();
    key(card(verde.id), 'Enter');
    const detail = screen.getByRole('region', { name: 'Detalle del reporte' });
    await within(detail).findByRole('heading', { level: 2, name: 'Falta de EPP' });

    fireEvent.click(
      within(within(detail).getByRole('group', { name: 'Severidad' })).getByRole('button', {
        name: 'Peligro',
      }),
    );
    expect(await within(detail).findByText('Severidad actualizada a peligro (rojo).')).toBeTruthy();
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => [c.url, c.body])).toEqual([
      [`/api/reports/${verde.id}/severity`, { severidadFinal: 'rojo' }],
    ]);
    // Estado sin cambios y la sugerencia de la IA a la vista.
    expect(within(detail).getByTestId('estado-reporte').textContent).toBe('Nuevo');
    expect(within(detail).getByText('Sugerido por IA')).toBeTruthy();
    expect(within(detail).getByText(/la IA sugirió controlado/)).toBeTruthy();

    // La lista refleja el cambio: el verde pasa arriba en su zona y cuenta como peligro.
    await waitFor(() =>
      expect(idsIn(screen.getByRole('list', { name: 'Alertas de Zona 4 – Chancado' }))).toEqual([
        verde.id,
        ambarZ4.id,
      ]),
    );
    expect(within(card(verde.id)).getByRole('img', { name: /peligro/ })).toBeTruthy();
    const summary = screen.getByRole('region', { name: 'Resumen del turno' });
    const peligro = within(within(summary).getByLabelText('Alertas abiertas por severidad'))
      .getByText('Peligro')
      .closest('div')!
      .querySelector('dd')!.textContent;
    expect(peligro).toBe('2');
    expect(roomLoads(calls)).toBe(1);
  });
});

describe('FE8 – filtros en la URL, sin recargar (HU-17 c. 2)', () => {
  it('cada filtro reduce la lista, se refleja en la query y no vuelve a pedir los reportes', async () => {
    const { rojo, ambar, verde, ambarZ4, calls, router } = setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    expect(roomLoads(calls)).toBe(1);

    fireEvent.change(screen.getByLabelText('Severidad'), { target: { value: 'ambar' } });
    // El grupo de la zona 4 sube: su ámbar es el más antiguo (orden del servidor).
    expect(visibleIds()).toEqual([ambar.id, ambarZ4.id]);
    expect(router.state.location.search).toBe('?severidad=ambar');
    expect(screen.getByText('Mostrando 2 de 4 alertas')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Zona'), { target: { value: 'z4' } });
    expect(visibleIds()).toEqual([ambarZ4.id]);
    expect(new URLSearchParams(router.state.location.search).get('zona')).toBe('z4');
    expect(screen.queryByRole('list', { name: 'Alertas de Zona 3' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'ENVIADO' } });
    expect(visibleIds()).toEqual([]);
    expect(screen.getByText('Ninguna alerta coincide con los filtros.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(router.state.location.search).toBe('');
    expect(visibleIds()).toEqual([rojo.id, ambar.id, ambarZ4.id, verde.id]);

    fireEvent.change(screen.getByLabelText('Tipo de riesgo'), { target: { value: 'gas' } });
    expect(visibleIds()).toEqual([rojo.id]);
    expect(router.state.location.search).toBe('?tipo=gas');

    expect(roomLoads(calls)).toBe(1);
    expect(router.state.location.pathname).toBe('/supervisor');
  });

  it('una URL compartida con filtros abre la vista ya filtrada', async () => {
    const { ambar, verde } = setup('/supervisor?estado=ENVIADO');
    await waitFor(() => expect(visibleIds()).toEqual([ambar.id, verde.id]));
    expect((screen.getByLabelText('Estado') as HTMLSelectElement).value).toBe('ENVIADO');
  });
});

describe('FE8 – alertas en vivo', () => {
  it('una alerta nueva por socket aparece en su grupo, se anima y se anuncia en aria-live', async () => {
    const { ambarZ4, verde } = setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    expect(liveRegion().getAttribute('aria-live')).toBe('polite');

    const nuevo: Report = makeReport({
      tipo: 'derrumbe',
      zonaId: 'z4',
      creadoEn: '2026-11-26T14:20:00.000Z',
    });
    serverEmit(fake, 'report:new', { report: nuevo });

    const z4 = screen.getByRole('list', { name: 'Alertas de Zona 4 – Chancado' });
    expect(idsIn(z4)).toEqual([nuevo.id, ambarZ4.id, verde.id]);
    expect(card(nuevo.id).classList.contains('sm-desk-card--new')).toBe(true);
    expect(card(ambarZ4.id).classList.contains('sm-desk-card--new')).toBe(false);
    expect(liveRegion().textContent).toBe(
      'Nueva alerta precaución: Derrumbe en Zona 4 – Chancado.',
    );
  });

  it('si los filtros la ocultan, el anuncio lo dice', async () => {
    setup('/supervisor?zona=z3');
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    serverEmit(fake, 'report:new', { report: makeReport({ tipo: 'gas', zonaId: 'z4' }) });
    expect(liveRegion().textContent).toMatch(/No se ve con los filtros actuales\.$/);
  });
});

describe('FE8 – teclado (HU-17 c. 3, WCAG 2.2 AA)', () => {
  it('flechas recorren la lista con un solo tabulable, Enter abre el panel y Esc lo cierra', async () => {
    const { rojo, ambar, verde, ambarZ4, calls, router } = setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });

    // Roving tabindex: solo la primera tarjeta entra en el orden de Tab.
    expect(card(rojo.id).tabIndex).toBe(0);
    expect(card(ambar.id).tabIndex).toBe(-1);
    expect(card(rojo.id).getAttribute('aria-keyshortcuts')).toBe('Enter R A C');

    card(rojo.id).focus();
    key(card(rojo.id), 'ArrowDown');
    expect(document.activeElement).toBe(card(ambar.id));
    key(card(ambar.id), 'ArrowDown'); // cruza de la zona 3 a la zona 4
    expect(document.activeElement).toBe(card(ambarZ4.id));
    key(card(ambarZ4.id), 'End');
    expect(document.activeElement).toBe(card(verde.id));
    key(card(verde.id), 'ArrowDown'); // no sale de la lista
    expect(document.activeElement).toBe(card(verde.id));
    key(card(verde.id), 'Home');
    expect(document.activeElement).toBe(card(rojo.id));
    key(card(rojo.id), 'ArrowDown');
    expect(card(ambar.id).tabIndex).toBe(0);
    expect(card(rojo.id).tabIndex).toBe(-1);

    key(card(ambar.id), 'Enter');
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/supervisor/reporte/${ambar.id}`),
    );
    const detail = screen.getByRole('region', { name: 'Detalle del reporte' });
    const title = within(detail).getByRole('heading', { level: 2, name: 'Derrame' });
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(card(ambar.id).getAttribute('aria-current')).toBe('true');
    // La lista sigue visible: se gestiona sin cambiar de pantalla y sin recargar.
    expect(visibleIds()).toHaveLength(4);
    expect(roomLoads(calls)).toBe(1);

    key(title, 'Escape');
    await waitFor(() => expect(router.state.location.pathname).toBe('/supervisor'));
    await waitFor(() => expect(document.activeElement).toBe(card(ambar.id)));
    expect(within(detail).getByText(/Elige una alerta de la lista/)).toBeTruthy();
  });

  it('R da "Recibido", A abre la asignación y C el cierre; las teclas no actúan en campos de texto', async () => {
    const { ambar, ambarZ4, rojo, calls } = setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    const posts = (suffix: string) =>
      calls.filter((c) => c.method === 'POST' && c.url.endsWith(suffix));
    const detail = () => screen.getByRole('region', { name: 'Detalle del reporte' });

    // R sobre una tarjeta aún no abierta: la abre y da "Recibido".
    card(ambar.id).focus();
    key(card(ambar.id), 'r');
    await waitFor(() => expect(posts(`/reports/${ambar.id}/ack`)).toHaveLength(1));
    await waitFor(() =>
      expect(within(detail()).getByTestId('estado-reporte').textContent).toBe('Recibido'),
    );
    expect(within(detail()).getByText(/Listo: el reporte quedó Recibido/)).toBeTruthy();

    // A con el detalle abierto: abre el formulario y lleva el foco a "Responsable".
    const heading = within(detail()).getByRole('heading', { level: 2, name: 'Derrame' });
    key(heading, 'A');
    const responsable = await within(detail()).findByLabelText('Responsable');
    await waitFor(() => expect(document.activeElement).toBe(responsable));
    // Escribir "c" en el campo no dispara el atajo de cerrar.
    expect(key(responsable, 'c')).toBe(true);
    fireEvent.click(within(detail()).getByRole('button', { name: 'Mantenimiento' }));
    fireEvent.click(within(detail()).getByRole('button', { name: 'Revisar y reparar' }));
    fireEvent.click(within(detail()).getByRole('button', { name: 'Confirmar asignación' }));
    await waitFor(() => expect(posts(`/reports/${ambar.id}/assign`)).toHaveLength(1));
    expect(posts(`/reports/${ambar.id}/assign`)[0]!.body).toMatchObject({
      responsable: 'Mantenimiento',
      accion: 'Revisar y reparar',
    });

    // C sobre otra tarjeta (en atención): la abre con el formulario de cierre.
    card(ambarZ4.id).focus();
    key(card(ambarZ4.id), 'c');
    const nota = await within(detail()).findByLabelText('Nota de cierre (opcional)');
    await waitFor(() => expect(document.activeElement).toBe(nota));
    fireEvent.click(within(detail()).getByRole('button', { name: 'Cerrar reporte' }));
    await waitFor(() => expect(posts(`/reports/${ambarZ4.id}/close`)).toHaveLength(1));

    // Los botones del panel declaran sus atajos.
    card(rojo.id).focus();
    key(card(rojo.id), 'Enter');
    const asignar = await within(detail()).findByRole('button', { name: 'Asignar' });
    expect(asignar.getAttribute('aria-keyshortcuts')).toBe('A');

    // R sobre un reporte ya recibido: no hace nada y lo anuncia.
    key(asignar, 'r');
    expect(posts(`/reports/${rojo.id}/ack`)).toHaveLength(0);
    expect(liveRegion().textContent).toBe(
      '"Recibido" no está disponible para un reporte en estado Recibido.',
    );
  });

  it('los atajos y el foco visible están documentados en pantalla', async () => {
    setup();
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    const help = screen.getByRole('region', { name: 'Atajos de teclado' });
    for (const k of ['↑ ↓', 'Enter', 'R', 'A', 'C', 'Esc']) {
      expect(within(help).getByText(k)).toBeTruthy();
    }
    expect(within(help).getByText('Recibido')).toBeTruthy();
  });
});

describe('FE8 – S02 bloqueante en desktop', () => {
  it('atrapa el foco en la alerta roja y Esc no la cierra', async () => {
    const incendio = makeReport({ severidadIA: 'rojo', tipo: 'incendio', zonaId: 'z3' });
    setup('/supervisor', 1280, [incendio]);
    await screen.findByRole('list', { name: 'Alertas de Zona 3' });
    serverEmit(fake, 'report:new', { report: incendio });
    const dialog = screen.getByRole('alertdialog');
    const ack = within(dialog).getByRole('button', { name: 'Recibido' });
    await waitFor(() => expect(document.activeElement).toBe(ack));

    // El foco no puede salir a la navegación del shell.
    const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
    act(() => within(nav).getAllByRole('link')[0]!.focus());
    expect(document.activeElement).toBe(ack);

    // Tab y Mayús+Tab dan la vuelta dentro del diálogo.
    expect(key(ack, 'Tab')).toBe(false);
    expect(key(ack, 'Tab', { shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(ack);

    key(ack, 'Escape');
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    fireEvent.click(ack);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    // Tras "Recibido" se abre el detalle en el panel derecho, no otra pantalla.
    const detail = screen.getByRole('region', { name: 'Detalle del reporte' });
    expect(await within(detail).findByRole('heading', { level: 2, name: 'Incendio' })).toBeTruthy();
  });
});
