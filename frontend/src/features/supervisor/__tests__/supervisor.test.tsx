import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRealtime } from '../../../core/realtime';
import type { FakeRealtime } from '../../../core/realtime/testing';
import { resetSessionStore } from '../../../core/store';
import { resetSupervisorStore, useSupervisorStore } from '../supervisorStore';
import {
  CHANNEL,
  PROTOCOL,
  ROOM_ID,
  installFakeRealtime,
  makeReport,
  mockSupervisorApi,
  renderSupervisor,
  serverEmit,
} from './helpers';

/** Vista de 360 px (celular de gama baja, RNF-13). */
let fake: FakeRealtime;
let vibrateMock: ReturnType<typeof vi.fn>;

function press(name: string | RegExp, container: HTMLElement = document.body) {
  fireEvent.click(within(container).getByRole('button', { name }));
}

function cardIds(): string[] {
  const list = screen.getByRole('list', { name: 'Alertas de la sala' });
  return [...list.querySelectorAll('[data-report-id]')].map((el) =>
    el.getAttribute('data-report-id')!,
  );
}

function postCalls<C extends { url: string; method: string }>(calls: C[], suffix: string) {
  return calls.filter((c) => c.method === 'POST' && c.url.endsWith(suffix));
}

beforeEach(() => {
  resetSessionStore();
  resetSupervisorStore();
  fake = installFakeRealtime();
  vibrateMock = vi.fn(() => true);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrateMock });
});

afterEach(() => {
  cleanup();
  resetRealtime();
  fake.restore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'vibrate');
});

describe('S01 compacto (HU-15 c. 3 y 4, HU-17 c. 4)', () => {
  it('carga la sala, ordena peligro primero y luego lo más reciente, con contadores', async () => {
    const verde = makeReport({ severidadIA: 'verde', tipo: 'epp_faltante' });
    const ambarNuevo = makeReport({ creadoEn: '2026-11-26T14:10:00.000Z' });
    const rojo = makeReport({
      severidadIA: 'rojo',
      tipo: 'gas',
      estado: 'RECIBIDO',
      anonimo: true,
      autorId: null,
    });
    const ambarViejo = makeReport({ creadoEn: '2026-11-26T13:50:00.000Z', estado: 'EN_ATENCION' });
    const { calls } = mockSupervisorApi([verde, ambarNuevo, rojo, ambarViejo]);

    renderSupervisor();
    await screen.findByRole('heading', { name: 'Alertas del turno' });
    await waitFor(() =>
      expect(cardIds()).toEqual([rojo.id, ambarNuevo.id, verde.id, ambarViejo.id]),
    );

    expect(calls.some((c) => c.url === `/api/rooms/${ROOM_ID}/reports`)).toBe(true);
    expect(fake.socket.token).toBe('token-supervisor');
    expect(fake.socket.joins()).toEqual([{ zonaId: 'z3', turnoId: 't-dia' }]);
    // La zona y el turno están en la cabecera de la app: S01 no los repite.
    expect(screen.queryByText('Zona 3 · turno día')).toBeNull();

    const options = (name: string) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}:`) }));
      const items = within(screen.getByRole('list', { name: `Opciones de ${name}` }))
        .getAllByRole('button')
        .map((o) => o.textContent);
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}:`) }));
      return items;
    };
    expect(options('Tipo')).toEqual([
      'Todos',
      expect.stringContaining('Peligro1'),
      expect.stringContaining('Precaución2'),
      expect.stringContaining('Controlado1'),
    ]);
    expect(options('Estado')).toContain('Nuevo2');
    expect(options('Estado')).toContain('En atención1');

    // Cada tarjeta: forma + texto de severidad, tipo, zona, hora, autor y estado.
    const first = screen.getByRole('link', { name: /Gas/ });
    expect(within(first).getByRole('img', { name: /peligro \(octágono/ })).toBeTruthy();
    expect(within(first).getByText('Operario anónimo')).toBeTruthy();
    expect(within(first).getByText('Recibido')).toBeTruthy();
    expect(within(first).getByText(/Zona 3 · \d\d\/\d\d\/\d{4} · \d\d:\d\d/)).toBeTruthy();
  });

  it('los desplegables de tipo y estado filtran la lista, se combinan y se pueden quitar', async () => {
    const rojo = makeReport({ severidadIA: 'rojo' });
    const ambar = makeReport({ estado: 'EN_ATENCION' });
    mockSupervisorApi([ambar, rojo]);
    renderSupervisor();
    await waitFor(() => expect(cardIds()).toEqual([rojo.id, ambar.id]));
    const choose = (name: string, option: string) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}:`) }));
      const list = screen.getByRole('list', { name: `Opciones de ${name}` });
      fireEvent.click(within(list).getByRole('button', { name: new RegExp(option) }));
    };

    // Los dos pueden estar abiertos a la vez.
    fireEvent.click(screen.getByRole('button', { name: /^Tipo:/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Estado:/ }));
    expect(screen.getByRole('list', { name: 'Opciones de Tipo' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Opciones de Estado' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Tipo:/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Estado:/ }));

    choose('Tipo', 'Peligro');
    expect(cardIds()).toEqual([rojo.id]);
    choose('Estado', 'En atención');
    expect(screen.getByText('No hay alertas con este filtro.')).toBeTruthy();
    choose('Tipo', 'Todos');
    expect(cardIds()).toEqual([ambar.id]);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(cardIds()).toEqual([rojo.id, ambar.id]);
  });

  it('la presencia muestra los operarios conectados de la sala', async () => {
    mockSupervisorApi([]);
    renderSupervisor();
    await screen.findByText('No hay alertas abiertas en tu sala. Todo en orden por ahora.');
    expect(screen.getByText('0 operarios conectados')).toBeTruthy();

    serverEmit(fake, 'room:presence', {
      room: CHANNEL,
      usuarios: [
        { userId: 'u-op001', nombre: 'Juan Quispe', rol: 'operario' },
        { userId: 'u-op002', nombre: 'Rubén Flores', rol: 'operario' },
        { userId: 'u-supervisor', nombre: 'Rosa Huamán', rol: 'supervisor' },
      ],
    });
    expect(screen.getByText('2 operarios conectados')).toBeTruthy();

    // La presencia de otra sala (p. ej., la de la brigada) no cambia el encabezado.
    serverEmit(fake, 'room:presence', {
      room: 'room:brigada',
      usuarios: [{ userId: 'u-op009', nombre: 'Otro', rol: 'operario' }],
    });
    expect(screen.getByText('2 operarios conectados')).toBeTruthy();
    expect(screen.getByText('En vivo')).toBeTruthy();
  });

  it('report:new ámbar aparece arriba como aviso, sin bloquear, y entra ordenado a la lista', async () => {
    const verde = makeReport({ severidadIA: 'verde', creadoEn: '2026-11-26T13:00:00.000Z' });
    mockSupervisorApi([verde]);
    renderSupervisor();
    await waitFor(() => expect(cardIds()).toEqual([verde.id]));

    const ambar = makeReport({ tipo: 'caida_objetos' });
    serverEmit(fake, 'report:new', { report: ambar });

    const notice = screen.getByRole('article', { name: 'Nuevo reporte' });
    expect(within(notice).getByText(/Nuevo reporte: Caída de objetos/)).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.querySelector('.sm-supervisor')!.hasAttribute('inert')).toBe(false);
    expect(cardIds()).toEqual([ambar.id, verde.id]);
    expect(vibrateMock).toHaveBeenCalledWith([120]); // vibración corta (HU-15 c. 5)

    press('Cerrar aviso', notice);
    expect(screen.queryByRole('article', { name: 'Nuevo reporte' })).toBeNull();
  });

  it('report:updated refleja el estado y report:voided quita la tarjeta', async () => {
    const a = makeReport();
    const b = makeReport({ severidadIA: 'verde', creadoEn: '2026-11-26T13:00:00.000Z' });
    mockSupervisorApi([a, b]);
    renderSupervisor();
    await waitFor(() => expect(cardIds()).toEqual([a.id, b.id]));

    serverEmit(fake, 'report:updated', {
      report: { ...b, estado: 'RECIBIDO' },
      deEstado: 'ENVIADO',
      aEstado: 'RECIBIDO',
      nota: null,
    });
    const cardB = document.querySelector(`[data-report-id="${b.id}"]`) as HTMLElement;
    expect(within(cardB).getByText('Recibido')).toBeTruthy();

    serverEmit(fake, 'report:voided', { reportId: a.id, motivo: 'duplicado' });
    expect(cardIds()).toEqual([b.id]);
  });

  it('help:request muestra el aviso "{operario} pide ayuda"', async () => {
    mockSupervisorApi([]);
    renderSupervisor();
    await screen.findByText(/No hay alertas abiertas/);
    serverEmit(fake, 'help:request', {
      operario: { id: 'u-op001', nombre: 'Juan Quispe' },
      mensaje: 'No sé qué tipo de riesgo es',
    });
    const notice = screen.getByRole('article', { name: 'Pedido de ayuda' });
    expect(within(notice).getByText('Juan Quispe pide ayuda')).toBeTruthy();
    expect(within(notice).getByText(/No sé qué tipo de riesgo es/)).toBeTruthy();
    press('Entendido', notice);
    expect(screen.queryByRole('article', { name: 'Pedido de ayuda' })).toBeNull();
  });

  it('al reconectar se reenvía room:join y se recargan los reportes', async () => {
    const { calls } = mockSupervisorApi([makeReport()]);
    renderSupervisor();
    await waitFor(() => expect(cardIds()).toHaveLength(1));
    const loads = () => calls.filter((c) => c.url === `/api/rooms/${ROOM_ID}/reports`).length;
    expect(loads()).toBe(1);

    fake.socket.dropConnection();
    await screen.findByText(/Conectando a las alertas en vivo/);
    fake.socket.serverConnect();

    expect(fake.socket.joins()).toHaveLength(2);
    await waitFor(() => expect(loads()).toBe(2));
    expect(await screen.findByText('En vivo')).toBeTruthy();
  });

  it('a 1280 px el shell desktop muestra el S01 completo de FE8, no la lista compacta', async () => {
    const r = makeReport();
    mockSupervisorApi([r]);
    renderSupervisor('/supervisor', 1280);
    await waitFor(() => expect(document.querySelector(`[data-report-id="${r.id}"]`)).toBeTruthy());
    expect(document.querySelector('[data-shell="desktop"]')).toBeTruthy();
    expect(document.querySelector('[data-view="desktop"]')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Alertas de la sala' })).toBeNull();
  });
});

describe('S02 – alerta entrante (HU-15 c. 1, 2 y 5; CU-07 1a)', () => {
  it('alert:emergency abre el overlay bloqueante que solo se cierra con "Recibido" (ack)', async () => {
    const emergency = makeReport({
      id: 'e1',
      tipo: 'incendio',
      severidadIA: 'rojo',
      emergencia: true,
      protocoloId: PROTOCOL.id,
    });
    // La sala carga vacía; el backend simulado conoce la emergencia para el ack.
    const api = mockSupervisorApi([emergency], ({ url }) =>
      url === `/api/rooms/${ROOM_ID}/reports` ? { body: { reports: [] } } : undefined,
    );
    renderSupervisor();
    await screen.findByText(/No hay alertas abiertas/);

    serverEmit(fake, 'alert:emergency', { report: emergency, protocolo: PROTOCOL });

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('Emergencia')).toBeTruthy();
    expect(within(dialog).getByText(/Incendio · Zona 3/)).toBeTruthy();
    expect(within(dialog).getByText(/Protocolo P-INC-01:/)).toBeTruthy();
    expect(vibrateMock).toHaveBeenCalledWith([900]); // vibración larga
    expect(document.querySelector('.sm-supervisor')!.hasAttribute('inert')).toBe(true);
    expect(document.activeElement?.textContent).toBe('Recibido');

    // Escape o tocar fuera no la cierran.
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.click(document.body);
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    press('Recibido', dialog);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(postCalls(api.calls, '/api/reports/e1/ack')).toHaveLength(1);
    // Tras el acuse se abre el detalle S03 con el estado nuevo.
    expect(await screen.findByRole('heading', { name: 'Incendio' })).toBeTruthy();
    expect(screen.getByTestId('estado-reporte').textContent).toBe('Recibido');
  });

  it('report:new rojo también es bloqueante; la reemisión no duplica la alerta', async () => {
    const red = makeReport({ id: 'r-red', severidadIA: 'rojo', tipo: 'derrumbe' });
    mockSupervisorApi([red]);
    renderSupervisor();
    await waitFor(() => expect(cardIds()).toEqual([red.id]));
    serverEmit(fake, 'report:new', { report: red });
    serverEmit(fake, 'report:new', { report: red }); // escalamiento a los 30 s
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    expect(screen.queryByText(/más en espera/)).toBeNull();
    expect(screen.queryByRole('article', { name: 'Nuevo reporte' })).toBeNull();
  });
});

describe('S03 – detalle y acciones (HU-16, CU-07)', () => {
  it('muestra datos, transcripción, "Sugerido por IA" y el protocolo citado', async () => {
    const r = makeReport({ id: 'd1', protocoloId: PROTOCOL.id, severidadFinal: 'rojo' });
    mockSupervisorApi([r]);
    renderSupervisor('/supervisor/reporte/d1');
    expect(await screen.findByRole('heading', { name: 'Derrame' })).toBeTruthy();
    expect(screen.getByText('Sugerido por IA')).toBeTruthy();
    expect(screen.getByText(/la IA sugirió precaución/)).toBeTruthy();
    expect(screen.getByText(/hay un derrame de aceite/)).toBeTruthy();
    expect(await screen.findByText(/Protocolo P-INC-01:/)).toBeTruthy();
    expect(document.querySelector('[data-slot="reconocer"]')).toBeTruthy();
  });

  it('flujo Recibido → Asignar → Cerrar llama a las rutas de BE8 y refleja el estado', async () => {
    const r = makeReport({ id: 'f1' });
    const { calls } = mockSupervisorApi([r]);
    renderSupervisor('/supervisor/reporte/f1');
    await screen.findByRole('heading', { name: 'Derrame' });
    const estado = () => screen.getByTestId('estado-reporte').textContent;
    expect(estado()).toBe('Nuevo');

    press('Recibido');
    await waitFor(() => expect(estado()).toBe('Recibido'));
    expect(postCalls(calls, '/api/reports/f1/ack')).toHaveLength(1);
    expect(screen.getByText(/Listo: el reporte quedó Recibido/)).toBeTruthy();

    press('Asignar');
    press('Cuadrilla de limpieza');
    press('Limpiar y asegurar la zona');
    press('Confirmar asignación');
    await waitFor(() => expect(estado()).toBe('En atención'));
    expect(postCalls(calls, '/api/reports/f1/assign')[0]!.body).toEqual({
      responsable: 'Cuadrilla de limpieza',
      accion: 'Limpiar y asegurar la zona',
    });
    expect(screen.getByText(/Asignado a Cuadrilla de limpieza/)).toBeTruthy();

    press('Cerrar');
    press('Riesgo corregido');
    press('Cerrar reporte');
    await waitFor(() => expect(estado()).toBe('Cerrado'));
    expect(postCalls(calls, '/api/reports/f1/close')[0]!.body).toEqual({
      nota: 'Riesgo corregido',
    });
    // Un reporte cerrado ya no tiene acciones de gestión.
    expect(screen.queryByRole('button', { name: 'Anular' })).toBeNull();
  });

  it('el selector guarda la severidad al instante y la refleja en la lista (EVF.6)', async () => {
    const r = makeReport({ id: 's1', estado: 'RECIBIDO' });
    const otro = makeReport({ id: 's2', severidadIA: 'rojo', tipo: 'gas' });
    const { calls } = mockSupervisorApi([r, otro]);
    renderSupervisor('/supervisor/reporte/s1');
    await screen.findByRole('heading', { name: 'Derrame' });

    press('Peligro', screen.getByRole('group', { name: 'Severidad' }));
    expect(await screen.findByText('Severidad actualizada a peligro (rojo).')).toBeTruthy();
    const patches = calls.filter((c) => c.method === 'PATCH');
    expect(patches.map((c) => [c.url, c.body])).toEqual([
      ['/api/reports/s1/severity', { severidadFinal: 'rojo' }],
    ]);
    // Sin otra acción: el estado no cambia y se conserva la sugerencia de la IA.
    expect(screen.getByTestId('estado-reporte').textContent).toBe('Recibido');
    expect(screen.getByText('Sugerido por IA')).toBeTruthy();
    expect(screen.getByText(/la IA sugirió precaución/)).toBeTruthy();
    expect(screen.queryByText(/Se guarda al tocar "/)).toBeNull();
    expect(vibrateMock).toHaveBeenCalled();

    // La lista de la sala ya lo tiene como rojo.
    const reports = useSupervisorStore.getState().reports;
    expect(reports.find((x) => x.id === 's1')?.severidadFinal).toBe('rojo');

    // La siguiente acción ya no reenvía la severidad.
    press('Asignar');
    press('Mantenimiento');
    press('Revisar y reparar');
    press('Confirmar asignación');
    await waitFor(() => expect(postCalls(calls, '/api/reports/s1/assign')).toHaveLength(1));
    expect(postCalls(calls, '/api/reports/s1/assign')[0]!.body).toEqual({
      responsable: 'Mantenimiento',
      accion: 'Revisar y reparar',
    });
  });

  it('sin red, la severidad queda de respaldo y viaja con la siguiente acción', async () => {
    const r = makeReport({ id: 's3', estado: 'RECIBIDO' });
    const { calls } = mockSupervisorApi([r], (call) => {
      if (call.method === 'PATCH') throw new TypeError('Failed to fetch');
      return undefined;
    });
    renderSupervisor('/supervisor/reporte/s3');
    await screen.findByRole('heading', { name: 'Derrame' });

    press('Peligro', screen.getByRole('group', { name: 'Severidad' }));
    expect(
      await screen.findByText('Sin señal. Peligro se guarda al tocar "Asignar".'),
    ).toBeTruthy();
    press('Asignar');
    press('Mantenimiento');
    press('Revisar y reparar');
    press('Confirmar asignación');
    await waitFor(() => expect(postCalls(calls, '/api/reports/s3/assign')).toHaveLength(1));
    expect(postCalls(calls, '/api/reports/s3/assign')[0]!.body).toMatchObject({
      severidadFinal: 'rojo',
    });
    await screen.findByText(/Asignado a Mantenimiento/);
  });

  it('Anular pide el motivo y no borra: llama a void con falsa_alarma', async () => {
    const r = makeReport({ id: 'v1' });
    const { calls } = mockSupervisorApi([r]);
    renderSupervisor('/supervisor/reporte/v1');
    await screen.findByRole('heading', { name: 'Derrame' });
    press('Anular');
    expect(
      (screen.getByRole('button', { name: 'Anular reporte' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    press('Falsa alarma');
    press('Anular reporte');
    await waitFor(() => expect(screen.getByTestId('estado-reporte').textContent).toBe('Anulado'));
    expect(postCalls(calls, '/api/reports/v1/void')[0]!.body).toEqual({ motivo: 'falsa_alarma' });
    expect(screen.getByText(/Queda registrado; no se borra/)).toBeTruthy();
  });
});
