import { useEffect, useState } from 'react';
import type { AnalyticsResponse, TelemetrySummaryResponse, ZonesResponse } from '@safemine/shared';
import { api, toFriendlyMessage } from '../../core/api';
import { isValidRange, toAnalyticsQuery, type HseFilters } from './filters';

export type Loadable<T> =
  | { status: 'loading'; data: T | null }
  | { status: 'ready'; data: T }
  | { status: 'error'; data: T | null; message: string };

/**
 * Pide los indicadores (`GET /api/analytics`) y el resumen de la conversación
 * (`GET /api/telemetry/summary`) cada vez que cambian los filtros. Las dos peticiones son
 * independientes: si la telemetría falla, los indicadores se siguen mostrando.
 */
export function useHseData(filters: HseFilters, reloadKey = 0) {
  const [analytics, setAnalytics] = useState<Loadable<AnalyticsResponse>>({
    status: 'loading',
    data: null,
  });
  const [telemetry, setTelemetry] = useState<Loadable<TelemetrySummaryResponse>>({
    status: 'loading',
    data: null,
  });
  const { desde, hasta, zona, turno } = filters;

  useEffect(() => {
    if (!isValidRange({ desde, hasta })) return;
    const controller = new AbortController();
    const { signal } = controller;
    setAnalytics((prev) => ({ status: 'loading', data: prev.data }));
    setTelemetry((prev) => ({ status: 'loading', data: prev.data }));

    api
      .call('analytics', { query: toAnalyticsQuery({ desde, hasta, zona, turno }), signal })
      .then((data) => {
        if (!signal.aborted) setAnalytics({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        setAnalytics((prev) => ({
          status: 'error',
          data: prev.data,
          message: toFriendlyMessage(error),
        }));
      });

    api
      .call('telemetrySummary', { query: { from: desde, to: hasta }, signal })
      .then((data) => {
        if (!signal.aborted) setTelemetry({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        setTelemetry((prev) => ({
          status: 'error',
          data: prev.data,
          message: toFriendlyMessage(error),
        }));
      });

    return () => controller.abort();
  }, [desde, hasta, zona, turno, reloadKey]);

  return { analytics, telemetry };
}

/** Catálogo de zonas y turnos para los filtros (`GET /api/zones`). Sin red, listas vacías. */
export function useZoneCatalog(): Pick<ZonesResponse, 'zonas' | 'turnos'> {
  const [catalog, setCatalog] = useState<Pick<ZonesResponse, 'zonas' | 'turnos'>>({
    zonas: [],
    turnos: [],
  });
  useEffect(() => {
    let cancelled = false;
    api
      .call('listZones')
      .then((res) => {
        if (!cancelled) setCatalog({ zonas: res.zonas, turnos: res.turnos });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return catalog;
}
