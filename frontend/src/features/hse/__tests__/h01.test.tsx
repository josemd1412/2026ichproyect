import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { AnalyticsResponse, TelemetrySummaryResponse } from '@safemine/shared';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';
import { renderApp } from '../../../app/__tests__/renderApp';
import { resetSessionStore } from '../../../core/store';
import { defaultRange, parseHseFilters } from '../filters';

/**
 * FE9 – H01 Indicadores HSE a 1280 px con `fetch` simulado: HU-19 criterios 1–3, HU-26
 * criterios 2–3 (calidad de la conversación y equidad del WER) y CU-09 (flujo 3a sin datos).
 */

const ANALYTICS: AnalyticsResponse = {
  desde: '2026-11-01',
  hasta: '2026-11-03',
  total: 12,
  porSeveridad: [
    { clave: 'rojo', total: 3 },
    { clave: 'ambar', total: 5 },
    { clave: 'verde', total: 4 },
  ],
  porTipo: [
    { clave: 'gas', total: 6 },
    { clave: 'derrame', total: 4 },
    { clave: 'caida_objetos', total: 2 },
  ],
  porZona: [
    { clave: 'Zona 3', total: 8 },
    { clave: 'Zona 4 – Chancado', total: 4 },
  ],
  porTurno: [{ clave: 'día', total: 12 }],
  porEstado: [{ clave: 'CERRADO', total: 7 }],
  emergencias: 2,
  tiempoMedioAcuseS: 45,
  tiempoMedioCierreMin: 95,
  tiempoMedianaCierreMin: 40,
  cerrados: 7,
  precisionIA: {
    evaluados: 8,
    coincidencias: 6,
    porcentaje: 75,
    matriz: [
      { ia: 'verde', final: 'verde', total: 2 },
      { ia: 'verde', final: 'ambar', total: 1 },
      { ia: 'verde', final: 'rojo', total: 0 },
      { ia: 'ambar', final: 'verde', total: 0 },
      { ia: 'ambar', final: 'ambar', total: 3 },
      { ia: 'ambar', final: 'rojo', total: 1 },
      { ia: 'rojo', final: 'verde', total: 0 },
      { ia: 'rojo', final: 'ambar', total: 0 },
      { ia: 'rojo', final: 'rojo', total: 1 },
    ],
  },
  clasificadosPorReglas: 3,
  porcentajeReglas: 25,
  serieDiaria: [
    { fecha: '2026-11-01', total: 5 },
    { fecha: '2026-11-02', total: 0 },
    { fecha: '2026-11-03', total: 7 },
  ],
};

const EMPTY: AnalyticsResponse = {
  ...ANALYTICS,
  total: 0,
  porSeveridad: [],
  porTipo: [],
  porZona: [],
  porTurno: [],
  porEstado: [],
  emergencias: 0,
  tiempoMedioAcuseS: null,
  tiempoMedioCierreMin: null,
  tiempoMedianaCierreMin: null,
  cerrados: 0,
  precisionIA: { evaluados: 0, coincidencias: 0, porcentaje: null, matriz: [] },
  clasificadosPorReglas: 0,
  porcentajeReglas: null,
  serieDiaria: [],
};

const TELEMETRY: TelemetrySummaryResponse = {
  totalEventos: 120,
  totalDialogos: 30,
  fallosPorEtapa: [
    { etapa: 'asr', fallos: 4, total: 40 },
    { etapa: 'llm', fallos: 2, total: 40 },
    { etapa: 'logica', fallos: 0, total: 40 },
  ],
  turnosPromedioPorDialogo: 2.4,
  latenciaP90Ms: [
    { etapa: 'asr', p90: 900 },
    { etapa: 'llm', p90: 2300 },
    { etapa: 'logica', p90: 40 },
  ],
  werPorGrupo: [
    { grupo: 'costa-f', wer: 0.12, muestras: 10 },
    { grupo: 'sierra-m', wer: 0.15, muestras: 10 },
  ],
  bargeIns: 3,
};

const ZONES = {
  zonas: [
    { id: 'z3', nombre: 'Zona 3', areaId: 'a1' },
    { id: 'z4', nombre: 'Zona 4 – Chancado', areaId: 'a1' },
  ],
  turnos: [
    { id: 't-dia', nombre: 'día', horaInicio: '07:00', horaFin: '19:00' },
    { id: 't-noche', nombre: 'noche', horaInicio: '19:00', horaFin: '07:00' },
  ],
  supervisor: null,
};

const CSV_TEXT = '﻿id,tipo,severidad\r\nr1,gas,rojo\r\n';

interface Call {
  url: string;
  headers: Record<string, string>;
}

interface Backend {
  analytics?: AnalyticsResponse | ((url: URL) => AnalyticsResponse);
  telemetry?: TelemetrySummaryResponse;
}

/** Backend simulado de H01: analytics, telemetría, zonas y CSV. */
function mockBackend({ analytics = ANALYTICS, telemetry = TELEMETRY }: Backend = {}) {
  const calls: Call[] = [];
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const raw = String(input);
    calls.push({ url: raw, headers: (init.headers as Record<string, string>) ?? {} });
    const url = new URL(raw, 'http://localhost');
    switch (url.pathname) {
      case '/api/analytics':
        return json(typeof analytics === 'function' ? analytics(url) : analytics);
      case '/api/telemetry/summary':
        return json(telemetry);
      case '/api/zones':
        return json(ZONES);
      case '/api/analytics/export.csv':
        return new Response(CSV_TEXT, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition':
              'attachment; filename="safemine-reportes_2026-11-01_2026-11-30.csv"',
          },
        });
      default:
        return new Response(JSON.stringify({ error: 'x', mensaje: 'No encontrado' }), {
          status: 404,
        });
    }
  });
  vi.stubGlobal('fetch', fn);
  return { calls };
}

function renderH01(path = '/hse', width = 1280) {
  return renderApp({ routes: discoverFeatureRoutes(), role: 'hse', width, path });
}

const analyticsCalls = (calls: Call[]) =>
  calls.filter((c) => c.url.startsWith('/api/analytics?')).map((c) => new URL(c.url, 'http://x'));

function card(label: string): HTMLElement {
  const summary = screen.getByRole('region', { name: 'Resumen del periodo' });
  const term = within(summary).getByText(label, { selector: 'dt' });
  return term.parentElement!;
}

// H01 se carga con `React.lazy` (EVF.5). Se precarga el módulo para que el tiempo de
// transformación de Vitest no compita con los `findBy*` (la ruta sigue pasando por `lazy`).
beforeAll(async () => {
  await import('../H01Indicators');
});

beforeEach(() => {
  resetSessionStore();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('FE9 – H01 a 1280 px (HU-19 c. 1)', () => {
  it('las tarjetas muestran los valores de la respuesta', async () => {
    mockBackend();
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    await screen.findByRole('region', { name: 'Resumen del periodo' }, { timeout: 5000 });

    expect(document.querySelector('[data-shell="desktop"] [data-view="h01"]')).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Indicadores de seguridad' }),
    ).toBeTruthy();
    expect(within(card('Reportes')).getByText('12')).toBeTruthy();
    expect(within(card('Emergencias')).getByText('2')).toBeTruthy();
    expect(within(card('Tiempo medio de acuse')).getByText('45 s')).toBeTruthy();
    expect(within(card('Tiempo medio de cierre')).getByText('1 h 35 min')).toBeTruthy();
    expect(within(card('Tiempo medio de cierre')).getByText('7 reportes cerrados')).toBeTruthy();
    expect(within(card('Mediana de cierre')).getByText('40 min')).toBeTruthy();
    expect(within(card('Precisión de la IA')).getByText('75 %')).toBeTruthy();
    expect(within(card('Precisión de la IA')).getByText(/6 de 8/)).toBeTruthy();
    expect(within(card('Clasificados por reglas')).getByText('25 %')).toBeTruthy();
  }, 15_000); // primer render de H01: carga diferida en frío bajo carga

  it('gráficos por zona, tipo, severidad y serie diaria: SVG con nombre, descripción y tabla', async () => {
    mockBackend();
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    await screen.findByRole('region', { name: 'Resumen del periodo' });

    const titles = [
      'Reportes por zona',
      'Reportes por tipo de riesgo',
      'Reportes por severidad',
      'Reportes por día',
    ];
    for (const title of titles) {
      const figure = screen.getByRole('figure', { name: title });
      const svg = within(figure).getByRole('img', { name: title });
      expect(svg.tagName.toLowerCase()).toBe('svg');
      expect(svg.getAttribute('aria-describedby')).toBeTruthy();
      const desc = document.getElementById(svg.getAttribute('aria-describedby')!)!;
      expect(desc.textContent).not.toBe('');
      // Tabla de datos alternativa dentro de <details>.
      const details = figure.querySelector('details')!;
      expect(within(details).getByText('Ver tabla de datos')).toBeTruthy();
      expect(within(details).getByRole('table', { name: title })).toBeTruthy();
    }

    const zonas = screen.getByRole('table', { name: 'Reportes por zona' });
    expect(within(zonas).getByRole('rowheader', { name: 'Zona 3' })).toBeTruthy();
    expect(within(zonas).getByRole('cell', { name: '8' })).toBeTruthy();
    const tipos = screen.getByRole('table', { name: 'Reportes por tipo de riesgo' });
    expect(within(tipos).getByRole('rowheader', { name: 'Caída de objetos' })).toBeTruthy();
    const dias = screen.getByRole('table', { name: 'Reportes por día' });
    expect(within(dias).getAllByRole('row')).toHaveLength(4);
    expect(
      screen.getByRole('img', { name: 'Reportes por zona' }).getAttribute('aria-describedby'),
    ).toBeTruthy();
    expect(
      document.getElementById(
        screen.getByRole('img', { name: 'Reportes por zona' }).getAttribute('aria-describedby')!,
      )!.textContent,
    ).toMatch(/Mayor: Zona 3 con 8/);
  });

  it('la severidad nunca va solo con color: etiqueta y forma en cada barra', async () => {
    mockBackend();
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    const figure = await screen.findByRole('figure', { name: 'Reportes por severidad' });
    const bars = figure.querySelectorAll('[data-bar]');
    expect([...bars].map((b) => b.getAttribute('data-bar'))).toEqual(['rojo', 'ambar', 'verde']);
    for (const bar of bars) {
      expect(bar.querySelector('path')).toBeTruthy();
      expect(bar.querySelector('text')!.textContent).toMatch(/Peligro|Precaución|Controlado/);
    }
    const table = within(figure).getByRole('table');
    expect(within(table).getByRole('rowheader', { name: 'Peligro (octágono)' })).toBeTruthy();
    expect(within(table).getByRole('rowheader', { name: 'Precaución (triángulo)' })).toBeTruthy();
    expect(within(table).getByRole('rowheader', { name: 'Controlado (círculo)' })).toBeTruthy();
  });

  it('la matriz de confusión IA × final muestra los conteos', async () => {
    mockBackend();
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    const table = await screen.findByRole('table', { name: /Matriz de confusión/ });
    const cell = (id: string) => table.querySelector<HTMLElement>(`[data-cell="${id}"]`)!;
    expect(within(cell('ambar-ambar')).getByText('3')).toBeTruthy();
    expect(within(cell('ambar-ambar')).getByText('coincide')).toBeTruthy();
    expect(within(cell('verde-ambar')).getByText('1')).toBeTruthy();
    expect(within(cell('rojo-verde')).getByText('0')).toBeTruthy();
    expect(within(table).getByRole('rowheader', { name: 'IA: Peligro' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Final: Controlado' })).toBeTruthy();
    expect(screen.getByText(/La IA acertó en 6 de 8 reportes revisados \(75 %\)/)).toBeTruthy();
  });
});

describe('FE9 – a 1280 px sin desplazamiento horizontal (HU-19 c. 3)', () => {
  it('los SVG escalan con viewBox (sin ancho fijo) y las rejillas no fijan anchos en px', async () => {
    mockBackend();
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    await screen.findByRole('region', { name: 'Resumen del periodo' });
    const svgs = document.querySelectorAll<SVGElement>('[data-view="h01"] svg.sm-hse-svg');
    expect(svgs.length).toBeGreaterThanOrEqual(6);
    for (const svg of svgs) {
      expect(svg.getAttribute('viewBox')).toMatch(/^0 0 \d+ \d+$/);
      expect(svg.hasAttribute('width')).toBe(false);
    }
    expect(document.querySelectorAll('[data-view="h01"] .sm-hse-grid').length).toBeGreaterThan(0);
    // La matriz es una tabla de 4 columnas de ancho fijo relativo (table-layout: fixed).
    expect(screen.getByRole('table', { name: /Matriz de confusión/ }).className).toContain(
      'sm-hse-matrix',
    );
  });
});

describe('FE9 – filtros en la URL', () => {
  it('sin fechas en la URL pide los últimos 30 días', async () => {
    const { calls } = mockBackend();
    renderH01('/hse');
    await screen.findByRole('region', { name: 'Resumen del periodo' });
    const range = defaultRange();
    const [first] = analyticsCalls(calls);
    expect(first!.searchParams.get('from')).toBe(range.desde);
    expect(first!.searchParams.get('to')).toBe(range.hasta);
    expect(first!.searchParams.has('zonaId')).toBe(false);
    expect(parseHseFilters(new URLSearchParams()).desde).toBe(range.desde);
  });

  it('cambiar zona, turno y fechas actualiza la query y vuelve a pedir los datos', async () => {
    const { calls } = mockBackend();
    const { router } = renderH01('/hse?desde=2026-11-01&hasta=2026-11-30');
    await screen.findByRole('region', { name: 'Resumen del periodo' });
    expect(analyticsCalls(calls)).toHaveLength(1);

    const zona = screen.getByLabelText('Zona');
    await waitFor(() => expect(within(zona).getByRole('option', { name: 'Zona 3' })).toBeTruthy());
    fireEvent.change(zona, { target: { value: 'z3' } });
    await waitFor(() => expect(analyticsCalls(calls)).toHaveLength(2));
    expect(router.state.location.search).toContain('zona=z3');
    expect(analyticsCalls(calls)[1]!.searchParams.get('zonaId')).toBe('z3');

    fireEvent.change(screen.getByLabelText('Turno'), { target: { value: 't-noche' } });
    await waitFor(() => expect(analyticsCalls(calls)).toHaveLength(3));
    expect(router.state.location.search).toContain('turno=t-noche');
    expect(analyticsCalls(calls)[2]!.searchParams.get('turnoId')).toBe('t-noche');

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-10' } });
    await waitFor(() => expect(analyticsCalls(calls)).toHaveLength(4));
    const last = analyticsCalls(calls)[3]!;
    expect(last.searchParams.get('from')).toBe('2026-11-10');
    expect(last.searchParams.get('to')).toBe('2026-11-30');
    expect(last.searchParams.get('zonaId')).toBe('z3');
    expect(router.state.location.search).toContain('desde=2026-11-10');
    // La telemetría usa el mismo rango.
    const tel = calls.filter((c) => c.url.startsWith('/api/telemetry/summary')).at(-1)!;
    expect(tel.url).toContain('from=2026-11-10');

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 días, sin filtros' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('un rango invertido no se pide y se explica', async () => {
    const { calls } = mockBackend();
    renderH01('/hse?desde=2026-11-20&hasta=2026-11-01');
    expect(
      await screen.findByText('La fecha «Desde» debe ser anterior o igual a «Hasta».'),
    ).toBeTruthy();
    expect(analyticsCalls(calls)).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Exportar CSV' })).toHaveProperty('disabled', true);
  });
});

describe('FE9 – Exportar CSV (HU-19 c. 2)', () => {
  it('llama a la ruta con los filtros, con el token, y dispara la descarga', async () => {
    const { calls } = mockBackend();
    const createObjectURL = vi.fn((blob: Blob) => {
      void blob;
      return 'blob:csv';
    });
    const revokeObjectURL = vi.fn();
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    onTestFinished(() => {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    });
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this);
    });

    renderH01('/hse?desde=2026-11-01&hasta=2026-11-30&zona=z3&turno=t-dia');
    await screen.findByRole('region', { name: 'Resumen del periodo' });
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    expect(
      await screen.findByText('Descargamos safemine-reportes_2026-11-01_2026-11-30.csv.'),
    ).toBeTruthy();
    const csvCall = calls.find((c) => c.url.startsWith('/api/analytics/export.csv'))!;
    const url = new URL(csvCall.url, 'http://x');
    expect(url.searchParams.get('from')).toBe('2026-11-01');
    expect(url.searchParams.get('to')).toBe('2026-11-30');
    expect(url.searchParams.get('zonaId')).toBe('z3');
    expect(url.searchParams.get('turnoId')).toBe('t-dia');
    expect(csvCall.headers.Authorization).toBe('Bearer token-hse');

    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.download).toBe('safemine-reportes_2026-11-01_2026-11-30.csv');
    expect(clicks[0]!.href).toBe('blob:csv');
    const blob = createObjectURL.mock.calls[0]![0];
    expect(blob.type).toBe('text/csv;charset=utf-8');
    // Conserva el BOM UTF-8 para que Excel lea las tildes.
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });
});

describe('FE9 – sin datos y plataforma', () => {
  it('sin reportes en el rango: "No hay reportes en estas fechas" (CU-09 3a)', async () => {
    mockBackend({ analytics: EMPTY });
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    expect(
      await screen.findByRole('heading', { name: 'No hay reportes en estas fechas' }),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Resumen del periodo' })).toBeNull();
    expect(screen.queryByRole('figure', { name: 'Reportes por zona' })).toBeNull();
  });

  it('el mensaje sin datos desaparece al cambiar a un rango con reportes', async () => {
    mockBackend({
      analytics: (url) => (url.searchParams.get('from') === '2026-10-01' ? ANALYTICS : EMPTY),
    });
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    await screen.findByRole('heading', { name: 'No hay reportes en estas fechas' });
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-10-01' } });
    await screen.findByRole('region', { name: 'Resumen del periodo' });
    expect(screen.queryByRole('heading', { name: 'No hay reportes en estas fechas' })).toBeNull();
  });

  it('a 360 px muestra el aviso de usar una computadora', async () => {
    const { calls } = mockBackend();
    renderH01('/hse', 360);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ábrela en una computadora' }),
    ).toBeTruthy();
    expect(document.querySelector('[data-view="h01"]')).toBeNull();
    expect(analyticsCalls(calls)).toHaveLength(0);
  });

  it('otro rol no ve H01', async () => {
    mockBackend();
    renderApp({ routes: discoverFeatureRoutes(), role: 'operario', width: 1280, path: '/hse' });
    expect(
      await screen.findByRole('heading', { name: 'Esta pantalla es para otro perfil' }),
    ).toBeTruthy();
  });
});

describe('FE9 – Calidad de la conversación (HU-26 c. 2 y 3)', () => {
  it('fallos por etapa, latencias p90, turnos y WER por grupo con la equidad', async () => {
    mockBackend();
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    const section = await screen.findByRole('region', { name: 'Calidad de la conversación' });
    await within(section).findByText('2.4');

    expect(within(section).getByRole('figure', { name: 'Fallos por etapa' })).toBeTruthy();
    const fallos = within(section).getByRole('table', { name: 'Fallos por etapa' });
    expect(within(fallos).getByRole('rowheader', { name: 'Reconocimiento de voz' })).toBeTruthy();
    const latencias = within(section).getByRole('table', { name: /90 %/ });
    expect(within(latencias).getByText('900 ms')).toBeTruthy();
    expect(within(latencias).getByText('2.3 s')).toBeTruthy();
    expect(within(latencias).getByText('4 / 40')).toBeTruthy();

    const wer = within(section).getByRole('table', { name: 'WER por grupo de hablantes' });
    expect(within(wer).getByRole('rowheader', { name: 'sierra-m' })).toBeTruthy();
    expect(within(wer).getByText('15 %')).toBeTruthy();

    const equity = section.querySelector('[data-equity]')!;
    expect(equity.getAttribute('data-equity')).toBe('cumple');
    expect(equity.textContent).toMatch(/cumple\..*3 pp.*máximo 5 pp/);
  });

  it('brecha de WER > 5 pp: no cumple y se registra como problema', async () => {
    mockBackend({
      telemetry: {
        ...TELEMETRY,
        werPorGrupo: [
          { grupo: 'costa-f', wer: 0.15, muestras: 4 },
          { grupo: 'sierra-m', wer: 0.4, muestras: 4 },
        ],
      },
    });
    renderH01('/hse?desde=2026-11-01&hasta=2026-11-03');
    const section = await screen.findByRole('region', { name: 'Calidad de la conversación' });
    await waitFor(() => expect(section.querySelector('[data-equity]')).toBeTruthy());
    const equity = section.querySelector('[data-equity]')!;
    expect(equity.getAttribute('data-equity')).toBe('no-cumple');
    expect(equity.textContent).toMatch(/«sierra-m» tiene 25 pp más de WER que «costa-f»/);
    expect(equity.textContent).toMatch(/problema a corregir/);
  });
});
