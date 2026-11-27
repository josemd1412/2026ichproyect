import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { RISK_TYPES, SEVERITIES, type Report } from '@safemine/shared';
import { useSession } from '../../../app/session';
import { useRealtimeEvent } from '../../../core/realtime';
import { Button, STATUS_DEFINITIONS } from '../../../design-system';
import { AlertCard, detailPath } from '../components/AlertCard';
import {
  connectedLabel,
  effectiveSeverity,
  RISK_TYPE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_STATUS,
  STATE_LABELS,
} from '../labels';
import { ReportDetail, type DetailCommand, type ReportDetailHandle } from '../S03ReportDetail';
import { useSupervisorRealtime } from '../SupervisorScreen';
import { useSupervisorStore } from '../supervisorStore';
import {
  applyFilters,
  countBy,
  FILTER_STATES,
  groupByZone,
  hasFilters,
  parseFilters,
  withFilter,
  withoutFilters,
  zoneKey,
  zoneName,
  type FilterKey,
} from './filters';
import { useZoneNames } from './useZoneNames';
import './desktop.css';

/** Duración de la animación de llegada de una alerta nueva (solo al llegar). */
export const ARRIVAL_MS = 2500;

/** Atajos de teclado del S01 completo (HU-17 criterio 3). Se muestran en la columna izquierda. */
export const SHORTCUTS: ReadonlyArray<{ keys: string; label: string }> = [
  { keys: '↑ ↓', label: 'Moverse por las alertas' },
  { keys: 'Inicio / Fin', label: 'Primera o última alerta' },
  { keys: 'Enter', label: 'Abrir el detalle' },
  { keys: 'R', label: 'Recibido' },
  { keys: 'A', label: 'Asignar' },
  { keys: 'C', label: 'Cerrar' },
  { keys: 'Esc', label: 'Cerrar el detalle' },
];

const COMMAND_KEYS: Record<string, DetailCommand> = { r: 'ack', a: 'assign', c: 'close' };
const COMMAND_LABELS: Record<DetailCommand, string> = {
  ack: 'Recibido',
  assign: 'Asignar',
  close: 'Cerrar',
};

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement && !['button', 'checkbox', 'radio'].includes(target.type))
  );
}

/**
 * S01 completo 💻 (≥ 1280 px; HU-17, RF-14, RNF-13): la supervisora en la caseta gestiona todo
 * sin cambiar de pantalla, en tres zonas:
 * 1. Filtros (zona, estado, tipo, severidad; en la URL), contadores, operarios conectados y atajos.
 * 2. Alertas agrupadas por zona, rojo arriba (orden del servidor), con flechas, Enter y R/A/C.
 * 3. Panel de detalle S03 integrado (`/supervisor/reporte/:id` conserva los filtros en la *query*).
 * Las alertas nuevas aparecen en su grupo con una animación breve y se anuncian en `aria-live`.
 */
export function SupervisorDesktop() {
  const { id: openId = null } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { sala } = useSession();
  const realtime = useSupervisorRealtime();
  const reports = useSupervisorStore((s) => s.reports);
  const status = useSupervisorStore((s) => s.status);
  const error = useSupervisorStore((s) => s.error);
  const zoneNames = useZoneNames();

  const filters = parseFilters(params);
  const visible = applyFilters(reports, filters);
  const groups = groupByZone(visible, zoneNames, sala);
  const order = groups.flatMap((g) => g.reports.map((r) => r.id));

  const [activeId, setActiveId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ id: string; command: DetailCommand } | null>(null);
  const [focusRequest, setFocusRequest] = useState<
    { kind: 'detail'; id: string } | { kind: 'card'; id: string } | null
  >(null);
  const [announcement, setAnnouncement] = useState('');
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<ReportDetailHandle>(null);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const tabbableId =
    (activeId && order.includes(activeId) ? activeId : null) ??
    (openId && order.includes(openId) ? openId : null) ??
    order[0] ??
    null;

  const search = params.toString();
  const suffix = search ? `?${search}` : '';
  const detailTo = (id: string) => `${detailPath(id)}${suffix}`;

  const operarios = realtime.presence.filter((p) => p.rol === 'operario');
  const open = reports.filter((r) => r.estado !== 'CERRADO');
  const bySeverity = countBy(open, effectiveSeverity);
  const byState = countBy(reports, (r) => r.estado);
  const zoneOptions = [
    ...new Set([
      ...(sala ? [sala.zonaId] : []),
      ...reports.map(zoneKey),
      ...Object.keys(zoneNames),
    ]),
  ].map((key) => ({ key, name: zoneName(key, zoneNames, sala) }));

  useEffect(() => {
    const pendingTimers = timers.current;
    return () => pendingTimers.forEach(clearTimeout);
  }, []);

  // Alerta nueva por socket: anuncio en aria-live y animación breve solo al llegar.
  useRealtimeEvent('report:new', ({ report }) => {
    const sev = SEVERITY_LABELS[effectiveSeverity(report)];
    const where = zoneName(zoneKey(report), zoneNames, sala);
    const hidden = applyFilters([report], parseFilters(params)).length === 0;
    setAnnouncement(
      `Nueva alerta ${sev.toLowerCase()}: ${RISK_TYPE_LABELS[report.tipo]} en ${where}.` +
        (hidden ? ' No se ve con los filtros actuales.' : ''),
    );
    setFresh((prev) => new Set(prev).add(report.id));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setFresh((prev) => {
        const next = new Set(prev);
        next.delete(report.id);
        return next;
      });
    }, ARRIVAL_MS);
    timers.current.add(timer);
  });

  // Foco después de navegar: al detalle (Enter) o de vuelta a la tarjeta (Esc).
  // Se espera a que la navegación termine (panel abierto o cerrado) antes de mover el foco.
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.kind === 'detail') {
      const title = document.getElementById('s03-titulo');
      if (openId !== focusRequest.id || !title) return;
      title.focus();
    } else {
      if (openId) return;
      cardElement(focusRequest.id)?.focus();
    }
    setFocusRequest(null);
  });

  // Atajo pulsado sobre una tarjeta aún no abierta: se abre y luego se ejecuta.
  useEffect(() => {
    if (!pending || pending.id !== openId || !detailRef.current) return;
    runCommand(pending.command);
    setPending(null);
  });

  function cardElement(id: string): HTMLElement | null {
    const cards = listRef.current?.querySelectorAll<HTMLElement>('[data-report-id]') ?? [];
    return [...cards].find((el) => el.dataset.reportId === id) ?? null;
  }

  function focusCard(id: string) {
    setActiveId(id);
    cardElement(id)?.focus();
  }

  function openDetail(id: string) {
    setActiveId(id);
    if (id !== openId) navigate(detailTo(id));
    setFocusRequest({ kind: 'detail', id });
  }

  function closeDetail() {
    if (!openId) return;
    const id = openId;
    navigate(`/supervisor${suffix}`);
    if (order.includes(id)) setFocusRequest({ kind: 'card', id });
  }

  function runCommand(command: DetailCommand) {
    const done = detailRef.current?.run(command) ?? false;
    if (!done) {
      const report = reports.find((r) => r.id === openId);
      setAnnouncement(
        `"${COMMAND_LABELS[command]}" no está disponible` +
          (report ? ` para un reporte en estado ${STATE_LABELS[report.estado]}.` : '.'),
      );
    }
  }

  function setFilter(key: FilterKey, value: string) {
    setParams(withFilter(params, key, value), { replace: true });
  }

  const onListKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-report-id]');
    const id = card?.dataset.reportId;
    if (!id || event.altKey || event.ctrlKey || event.metaKey) return;
    const index = order.indexOf(id);
    const move = (to: number) => {
      event.preventDefault();
      const target = order[Math.max(0, Math.min(order.length - 1, to))];
      if (target) focusCard(target);
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(order.length - 1);
    else if (event.key === 'Enter') {
      event.preventDefault();
      openDetail(id);
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (isTextField(event.target)) return;
    if (event.key === 'Escape') {
      if (!openId) return;
      event.preventDefault();
      closeDetail();
      return;
    }
    const command = COMMAND_KEYS[event.key.toLowerCase()];
    if (!command) return;
    event.preventDefault();
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-report-id]');
    const target = card?.dataset.reportId ?? openId;
    if (!target) {
      setAnnouncement('Primero elige una alerta con las flechas y Enter.');
      return;
    }
    if (target === openId && detailRef.current) {
      runCommand(command);
      return;
    }
    setActiveId(target);
    setPending({ id: target, command });
    navigate(detailTo(target));
  };

  const filtersOn = hasFilters(filters);

  return (
    <div className="sm-desk" data-view="desktop" onKeyDown={onKeyDown}>
      <header className="sm-desk__header">
        <h1 id="s01-titulo">Alertas del turno</h1>
        {sala ? (
          <p className="sm-desk__room">
            {sala.zonaNombre} · turno {sala.turnoNombre}
          </p>
        ) : null}
        <p className={`sm-live sm-live--${realtime.live ? 'on' : 'off'}`} role="status">
          {realtime.live ? 'En vivo' : (realtime.error ?? 'Conectando a las alertas en vivo…')}
        </p>
      </header>

      <div className="sm-desk__columns">
        <div className="sm-desk__side">
          <section className="sm-desk__panel" aria-labelledby="desk-filtros">
            <h2 id="desk-filtros">Filtros</h2>
            <div className="sm-desk__filters">
              <FilterSelect
                label="Zona"
                value={filters.zona ?? ''}
                onChange={(v) => setFilter('zona', v)}
                options={zoneOptions.map((z) => ({ value: z.key, label: z.name }))}
                all="Todas las zonas"
              />
              <FilterSelect
                label="Estado"
                value={filters.estado ?? ''}
                onChange={(v) => setFilter('estado', v)}
                options={FILTER_STATES.map((s) => ({ value: s, label: STATE_LABELS[s] }))}
                all="Todos los estados"
              />
              <FilterSelect
                label="Tipo de riesgo"
                value={filters.tipo ?? ''}
                onChange={(v) => setFilter('tipo', v)}
                options={RISK_TYPES.map((t) => ({ value: t, label: RISK_TYPE_LABELS[t] }))}
                all="Todos los tipos"
              />
              <FilterSelect
                label="Severidad"
                value={filters.severidad ?? ''}
                onChange={(v) => setFilter('severidad', v)}
                options={SEVERITIES.toReversed().map((s) => ({
                  value: s,
                  label: SEVERITY_LABELS[s],
                }))}
                all="Todas las severidades"
              />
            </div>
            <p className="sm-desk__shown" role="status">
              {visible.length === reports.length
                ? `Mostrando las ${reports.length} alertas`
                : `Mostrando ${visible.length} de ${reports.length} alertas`}
            </p>
            {filtersOn ? (
              <Button
                variant="secondary"
                onClick={() => setParams(withoutFilters(params), { replace: true })}
              >
                Quitar filtros
              </Button>
            ) : null}
          </section>

          <section className="sm-desk__panel" aria-labelledby="desk-resumen">
            <h2 id="desk-resumen">Resumen del turno</h2>
            <dl className="sm-desk__counters" aria-label="Alertas abiertas por severidad">
              {SEVERITIES.toReversed().map((sev) => {
                const def = STATUS_DEFINITIONS[SEVERITY_STATUS[sev]];
                return (
                  <div key={sev} className={`sm-counter sm-counter--${sev}`}>
                    <dt>
                      <span aria-hidden="true">{def.glyph} </span>
                      {SEVERITY_LABELS[sev]}
                    </dt>
                    <dd>{bySeverity.get(sev) ?? 0}</dd>
                  </div>
                );
              })}
            </dl>
            <dl className="sm-desk__counters" aria-label="Alertas por estado">
              {FILTER_STATES.map((st) => (
                <div key={st} className="sm-counter">
                  <dt>{STATE_LABELS[st]}</dt>
                  <dd>{byState.get(st) ?? 0}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="sm-desk__panel" aria-labelledby="desk-presencia">
            <h2 id="desk-presencia">En la sala</h2>
            <p className="sm-desk__presence" aria-live="polite">
              {connectedLabel(operarios.length)}
            </p>
            {operarios.length > 0 ? (
              <ul className="sm-desk__people">
                {operarios.map((p) => (
                  <li key={p.userId}>{p.nombre}</li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="sm-desk__panel" aria-labelledby="desk-atajos">
            <h2 id="desk-atajos">Atajos de teclado</h2>
            <dl className="sm-desk__shortcuts">
              {SHORTCUTS.map((s) => (
                <div key={s.keys}>
                  <dt>
                    <kbd>{s.keys}</kbd>
                  </dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <section
          className="sm-desk__list"
          aria-labelledby="desk-lista"
          aria-describedby="desk-lista-ayuda"
          ref={listRef}
          onKeyDown={onListKeyDown}
        >
          <h2 id="desk-lista">Alertas por zona</h2>
          <p id="desk-lista-ayuda" className="sm-visually-hidden">
            Usa las flechas para moverte, Enter para abrir el detalle y R, A o C para Recibido,
            Asignar o Cerrar.
          </p>
          {!sala ? (
            <p className="sm-s01__empty">
              No tienes una sala asignada en este turno. Pide a soporte que revise tu zona y tu
              turno.
            </p>
          ) : null}
          {status === 'loading' ? <p role="status">Cargando las alertas de tu sala…</p> : null}
          {error ? (
            <p className="sm-s01__message" role="status">
              {error}
            </p>
          ) : null}
          {sala && status === 'ready' && reports.length === 0 ? (
            <p className="sm-s01__empty">
              No hay alertas abiertas en tu sala. Todo en orden por ahora.
            </p>
          ) : null}
          {reports.length > 0 && visible.length === 0 ? (
            <p className="sm-s01__empty">Ninguna alerta coincide con los filtros.</p>
          ) : null}

          {groups.map((group) => (
            <section
              key={group.key}
              className="sm-desk__group"
              aria-labelledby={`desk-zona-${group.key}`}
            >
              <h3 id={`desk-zona-${group.key}`}>
                {group.name}{' '}
                <span className="sm-desk__group-count">
                  ({group.reports.length === 1 ? '1 alerta' : `${group.reports.length} alertas`})
                </span>
              </h3>
              <ol className="sm-alert-list" aria-label={`Alertas de ${group.name}`}>
                {group.reports.map((r: Report) => (
                  <li key={r.id}>
                    <AlertCard
                      report={r}
                      sala={sala}
                      presence={realtime.presence}
                      zoneName={group.name}
                      to={detailTo(r.id)}
                      tabIndex={r.id === tabbableId ? 0 : -1}
                      aria-current={r.id === openId ? 'true' : undefined}
                      aria-keyshortcuts="Enter R A C"
                      className={[
                        r.id === openId ? 'sm-desk-card--open' : '',
                        fresh.has(r.id) ? 'sm-desk-card--new' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onFocus={() => setActiveId(r.id)}
                      onClick={(e) => {
                        e.preventDefault();
                        openDetail(r.id);
                      }}
                    />
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </section>

        <section className="sm-desk__detail" aria-label="Detalle del reporte">
          {openId ? (
            <>
              <Button
                variant="secondary"
                className="sm-desk__close"
                aria-keyshortcuts="Escape"
                onClick={closeDetail}
              >
                Cerrar detalle (Esc)
              </Button>
              <ReportDetail key={openId} reportId={openId} embedded ref={detailRef} />
            </>
          ) : (
            <p className="sm-desk__placeholder">
              Elige una alerta de la lista para ver el detalle y gestionarla aquí mismo.
            </p>
          )}
        </section>
      </div>

      <div
        className="sm-visually-hidden"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label="Avisos de alertas nuevas"
      >
        {announcement}
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  all,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  all: string;
}) {
  const id = `desk-filtro-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <div className="sm-desk__filter">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="sm-input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
