import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SEVERITIES, type Protocol, type Report, type Severity } from '@safemine/shared';
import { ApiRequestError, toFriendlyMessage } from '../../core/api';
import { vibrate } from '../../core/feedback';
import { Button, StatusShape } from '../../design-system';
import {
  ackReport,
  assignReport,
  changeSeverity,
  closeReport,
  fetchReport,
  loadProtocol,
  voidReport,
} from './actions';
import { useIsBrigade, useZoneLabel } from './brigade';
import { DictateButton } from './components/DictateButton';
import {
  authorLabel,
  effectiveSeverity,
  formatTime,
  RISK_TYPE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_STATUS,
  STATE_LABELS,
  VOID_REASON_LABELS,
} from './labels';
import { RecognizeSlot } from './RecognizeSlot';
import { useSupervisorRealtime } from './SupervisorScreen';
import { useSupervisorStore } from './supervisorStore';

/** Opciones rápidas por toque para asignar (Flujo 1, paso 9: "Asignar a cuadrilla de limpieza"). */
export const QUICK_RESPONSIBLES = [
  'Cuadrilla de limpieza',
  'Mantenimiento',
  'Electricista de turno',
  'Brigada de emergencia',
] as const;
export const QUICK_ACTIONS = [
  'Aislar y señalizar el área',
  'Limpiar y asegurar la zona',
  'Revisar y reparar',
  'Evacuar la zona',
] as const;
export const QUICK_CLOSE_NOTES = ['Riesgo corregido', 'Área limpia y segura'] as const;

type Panel = 'none' | 'assign' | 'close' | 'void';
type VoidMotive = keyof typeof VOID_REASON_LABELS;

/** Color del semáforo en palabras, para la confirmación del cambio de severidad (EVF.6). */
const SEVERITY_COLORS: Record<Severity, string> = { verde: 'verde', ambar: 'ámbar', rojo: 'rojo' };

/** Confirmación del cambio de severidad: "Severidad actualizada a precaución (ámbar)." */
export function severityConfirmation(severity: Severity): string {
  return `Severidad actualizada a ${SEVERITY_LABELS[severity].toLowerCase()} (${SEVERITY_COLORS[severity]}).`;
}

/** Sin red: próxima acción que guarda la severidad elegida como respaldo, según el estado. */
const NEXT_ACTION: Partial<Record<Report['estado'], string>> = {
  ENVIADO: 'Recibido',
  RECIBIDO: 'Asignar',
  EN_ATENCION: 'Cerrar',
};

function QuickOptions({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onPick: (option: string) => void;
}) {
  return (
    <div className="sm-quick" role="group" aria-label={label}>
      {options.map((option) => (
        <Button
          key={option}
          variant={value === option ? 'primary' : 'secondary'}
          aria-pressed={value === option}
          onClick={() => onPick(option)}
        >
          {option}
        </Button>
      ))}
    </div>
  );
}

/**
 * S03 – Detalle del reporte (📱 y 💻; CU-07, HU-16): datos, transcripción, etiqueta "Sugerido por
 * IA", severidad de la IA frente a la final, protocolo citado y acciones con botones grandes
 * (Recibido, Asignar, Cerrar, Anular y cambio de severidad). Cada acción confirma en pantalla y
 * refleja el nuevo estado. La severidad se guarda al tocarla, sin cambiar el estado (EVF.6). El botón "Reconocer" (FE7) va en `RecognizeSlot`.
 */
export function ReportDetailScreen() {
  const { id = '' } = useParams();
  return <ReportDetail reportId={id} />;
}

/** Atajos de teclado del panel de detalle en desktop (FE8): R = Recibido, A = Asignar, C = Cerrar. */
export type DetailCommand = 'ack' | 'assign' | 'close';

export interface ReportDetailHandle {
  /** Ejecuta la acción si el estado del reporte la admite; devuelve `false` si no. */
  run(command: DetailCommand): boolean;
}

export interface ReportDetailProps {
  reportId: string;
  /**
   * Panel dentro del S01 completo de desktop (FE8): título `h2`, sin enlace "Volver" y con
   * `aria-keyshortcuts` en las acciones.
   */
  embedded?: boolean;
  ref?: Ref<ReportDetailHandle>;
}

/** Contenido de S03 para un reporte. Lo usan la pantalla móvil y el panel derecho de desktop. */
export function ReportDetail({ reportId: id, embedded = false, ref }: ReportDetailProps) {
  const realtime = useSupervisorRealtime();
  const brigade = useIsBrigade();
  const zoneOf = useZoneLabel();
  const stored = useSupervisorStore((s) => s.reports.find((r) => r.id === id));
  const listStatus = useSupervisorStore((s) => s.status);
  const protocols = useSupervisorStore((s) => s.protocols);

  /** Último reporte conocido (se conserva al anular, cuando sale de la lista). */
  const [local, setLocal] = useState<Report | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>('none');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /** Severidad elegida sin red (respaldo): viaja con la siguiente acción (EVF.6). */
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [savingSeverity, setSavingSeverity] = useState(false);
  const [responsable, setResponsable] = useState('');
  const [accion, setAccion] = useState('');
  const [nota, setNota] = useState('');
  const [motivo, setMotivo] = useState<VoidMotive | null>(null);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const ids = useId();
  const commandRef = useRef<(command: DetailCommand) => boolean>(() => false);
  useImperativeHandle(ref, () => ({ run: (command) => commandRef.current(command) }), []);

  // Al abrir un formulario con un atajo, el foco va a su primer campo.
  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  const report = stored ?? (local?.id === id ? local : null);

  // Abierto desde un enlace: si la sala ya cargó y no lo tiene, se pide por id.
  useEffect(() => {
    if (stored || (local && local.id === id)) return;
    if (listStatus === 'loading' || listStatus === 'idle') return;
    let cancelled = false;
    fetchReport(id)
      .then((r) => !cancelled && setLocal(r))
      .catch((e: unknown) => !cancelled && setLoadError(toFriendlyMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [id, stored, local, listStatus]);

  const protocolId = report?.protocoloId ?? null;
  const protocol: Protocol | null = protocolId ? (protocols[protocolId] ?? null) : null;
  useEffect(() => {
    if (protocolId && !protocol) void loadProtocol(protocolId).catch(() => undefined);
  }, [protocolId, protocol]);

  const Heading = embedded ? 'h2' : 'h1';
  const Subheading = embedded ? 'h3' : 'h2';
  const shortcut = (key: string) => (embedded ? { 'aria-keyshortcuts': key } : {});

  if (!report) {
    return (
      <section className="sm-s03" aria-labelledby="s03-titulo">
        <Heading id="s03-titulo">Detalle del reporte</Heading>
        <p role="status">{loadError ?? 'Cargando el reporte…'}</p>
        {embedded ? null : <BackLink />}
      </section>
    );
  }

  const current = effectiveSeverity(report);
  const final = report.estado === 'CERRADO' || report.estado === 'ANULADO';
  const pendingSeverity = severity && severity !== current ? severity : undefined;
  const nextAction = NEXT_ACTION[report.estado];

  const run = async (action: () => Promise<Report>, done: (r: Report) => string) => {
    setBusy(true);
    setActionError(null);
    setConfirmation(null);
    try {
      const updated = await action();
      setLocal(updated);
      setSeverity(null);
      setPanel('none');
      vibrate('doble');
      setConfirmation(done(updated));
    } catch (error) {
      setActionError(toFriendlyMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const stateText = (r: Report) => STATE_LABELS[r.estado];

  const onAck = () =>
    run(
      () => ackReport(report.id, pendingSeverity),
      (r) => `Listo: el reporte quedó ${stateText(r)}. Avisamos al operario.`,
    );

  const onAssign = () =>
    run(
      () =>
        assignReport(report.id, {
          responsable: responsable.trim(),
          accion: accion.trim(),
          severidadFinal: pendingSeverity,
        }),
      (r) =>
        `Asignado a ${responsable.trim()}. El reporte quedó ${stateText(r)} y avisamos al operario.`,
    );

  const onClose = () =>
    run(
      () => closeReport(report.id, { nota, severidadFinal: pendingSeverity }),
      (r) => `Listo: el reporte quedó ${stateText(r)}. Avisamos al operario.`,
    );

  /**
   * EVF.6: el selector guarda al instante con `PATCH /reports/:id/severity`, sin cambiar el estado.
   * Sin red, la elección queda como respaldo y se envía con la siguiente acción.
   */
  const onPickSeverity = async (next: Severity) => {
    if (busy || savingSeverity) return;
    if (next === report.severidadFinal) {
      setSeverity(null);
      return;
    }
    setSavingSeverity(true);
    setActionError(null);
    setConfirmation(null);
    try {
      const updated = await changeSeverity(report.id, next);
      setLocal(updated);
      setSeverity(null);
      vibrate('doble');
      setConfirmation(severityConfirmation(next));
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 0 && nextAction) {
        setSeverity(next);
      } else {
        setSeverity(null);
        setActionError(toFriendlyMessage(error));
      }
    } finally {
      setSavingSeverity(false);
    }
  };

  const onVoid = () => {
    if (!motivo) return;
    void run(
      () => voidReport(report.id, { motivo, nota }),
      () =>
        `Reporte anulado como ${VOID_REASON_LABELS[motivo].toLowerCase()}. Queda registrado; no se borra.`,
    );
  };

  const openPanel = (next: Panel) => {
    setConfirmation(null);
    setActionError(null);
    setPanel(panel === next ? 'none' : next);
  };

  commandRef.current = (command) => {
    if (busy || final) return false;
    if (command === 'ack' && report.estado === 'ENVIADO') {
      void onAck();
      return true;
    }
    if (command === 'assign' && report.estado === 'RECIBIDO') {
      setConfirmation(null);
      setActionError(null);
      setPanel('assign');
      setFocusTarget(`${ids}-resp`);
      return true;
    }
    if (command === 'close' && report.estado === 'EN_ATENCION') {
      setConfirmation(null);
      setActionError(null);
      setPanel('close');
      setFocusTarget(`${ids}-nota`);
      return true;
    }
    return false;
  };

  return (
    <section className="sm-s03" aria-labelledby="s03-titulo">
      {embedded ? null : <BackLink />}
      <header className="sm-s03__header">
        <StatusShape status={SEVERITY_STATUS[current]} size="compact" />
        <div>
          <Heading id="s03-titulo" tabIndex={-1}>
            {RISK_TYPE_LABELS[report.tipo]}
          </Heading>
          <p className="sm-s03__state">
            Estado: <strong data-testid="estado-reporte">{STATE_LABELS[report.estado]}</strong>
            {report.emergencia ? (
              <span className="sm-badge sm-badge--danger">Emergencia</span>
            ) : null}
          </p>
        </div>
      </header>

      <p className="sm-s03__confirmation" role="status" aria-live="polite">
        {confirmation}
      </p>
      {actionError ? (
        <p className="sm-s03__error" role="status">
          {actionError}
        </p>
      ) : null}

      <section className="sm-s03__ia" aria-label="Clasificación">
        <p className="sm-tag">Sugerido por IA</p>
        <p>
          La IA sugirió <strong>{SEVERITY_LABELS[report.severidadIA]}</strong> (confianza{' '}
          {Math.round(report.confianza * 100)} %).
          {report.provisional ? ' Clasificación provisional (sin conexión con la IA).' : ''}
        </p>
        <p>
          Severidad final:{' '}
          <strong>
            {report.severidadFinal ? SEVERITY_LABELS[report.severidadFinal] : 'sin cambios'}
          </strong>
          {report.severidadFinal && report.severidadFinal !== report.severidadIA
            ? ` (la IA sugirió ${SEVERITY_LABELS[report.severidadIA].toLowerCase()})`
            : ''}
        </p>
      </section>

      {report.accionBrigada ? (
        <p className="sm-s03__confirmation">Asignado a la brigada: {report.accionBrigada}</p>
      ) : null}

      <dl className="sm-s03__data">
        <div>
          <dt>Zona</dt>
          <dd>{zoneOf(report)}</dd>
        </div>
        {report.ubicacion ? (
          <div>
            <dt>Ubicación</dt>
            <dd>{report.ubicacion}</dd>
          </div>
        ) : null}
        <div>
          <dt>Hora</dt>
          <dd>{formatTime(report.creadoEn)}</dd>
        </div>
        <div>
          <dt>Autor</dt>
          <dd>{authorLabel(report, realtime.presence)}</dd>
        </div>
        {report.personasAfectadas !== null ? (
          <div>
            <dt>Personas afectadas</dt>
            <dd>{report.personasAfectadas}</dd>
          </div>
        ) : null}
        {report.descripcion ? (
          <div>
            <dt>Descripción</dt>
            <dd>{report.descripcion}</dd>
          </div>
        ) : null}
      </dl>

      {report.transcripcion ? (
        <figure className="sm-s03__transcript">
          <figcaption>Lo que dijo el operario</figcaption>
          <blockquote>“{report.transcripcion}”</blockquote>
        </figure>
      ) : null}

      {protocol ? (
        <section className="sm-s03__protocol" aria-label="Protocolo citado">
          <p>
            <strong>Protocolo {protocol.codigo}:</strong> {protocol.titulo}
          </p>
          <ol>
            {protocol.pasosInmediatos.map((paso) => (
              <li key={paso}>{paso}</li>
            ))}
          </ol>
        </section>
      ) : null}

      {!final && !brigade ? (
        <section className="sm-s03__severity" aria-labelledby={`${ids}-sev`}>
          <Subheading id={`${ids}-sev`}>Cambiar severidad</Subheading>
          <p className="sm-s03__hint">Se guarda al tocar. La sugerencia de la IA se conserva.</p>
          <div className="sm-quick" role="group" aria-label="Severidad">
            {SEVERITIES.toReversed().map((sev) => {
              const selected = (severity ?? current) === sev;
              return (
                <Button
                  key={sev}
                  variant={selected ? 'primary' : 'secondary'}
                  aria-pressed={selected}
                  aria-busy={savingSeverity && selected ? true : undefined}
                  onClick={() => void onPickSeverity(sev)}
                >
                  {SEVERITY_LABELS[sev]}
                </Button>
              );
            })}
          </div>
          {pendingSeverity && nextAction ? (
            <p role="status">
              {`Sin señal. ${SEVERITY_LABELS[pendingSeverity]} se guarda al tocar "${nextAction}".`}
            </p>
          ) : null}
        </section>
      ) : null}

      {!final ? (
        <section className="sm-s03__actions" aria-label="Acciones">
          {report.estado === 'ENVIADO' ? (
            <Button variant="primary" fullWidth disabled={busy} onClick={onAck} {...shortcut('R')}>
              Recibido
            </Button>
          ) : null}

          {report.estado === 'RECIBIDO' && !brigade ? (
            <Button
              variant={panel === 'assign' ? 'secondary' : 'primary'}
              fullWidth
              aria-expanded={panel === 'assign'}
              onClick={() => openPanel('assign')}
              {...shortcut('A')}
            >
              Asignar
            </Button>
          ) : null}
          {panel === 'assign' && report.estado === 'RECIBIDO' ? (
            <div className="sm-s03__panel">
              <label htmlFor={`${ids}-resp`}>Responsable</label>
              <QuickOptions
                label="Responsables frecuentes"
                options={QUICK_RESPONSIBLES}
                value={responsable}
                onPick={setResponsable}
              />
              <input
                id={`${ids}-resp`}
                className="sm-input"
                value={responsable}
                maxLength={120}
                onChange={(e) => setResponsable(e.target.value)}
                placeholder="Otro responsable"
              />
              <DictateButton label="responsable" onText={setResponsable} />

              <label htmlFor={`${ids}-acc`}>Acción correctiva</label>
              <QuickOptions
                label="Acciones frecuentes"
                options={QUICK_ACTIONS}
                value={accion}
                onPick={setAccion}
              />
              <input
                id={`${ids}-acc`}
                className="sm-input"
                value={accion}
                maxLength={500}
                onChange={(e) => setAccion(e.target.value)}
                placeholder="Otra acción"
              />
              <DictateButton label="acción" onText={setAccion} />

              <Button
                variant="primary"
                fullWidth
                disabled={busy || !responsable.trim() || !accion.trim()}
                onClick={onAssign}
              >
                Confirmar asignación
              </Button>
            </div>
          ) : null}

          {report.estado === 'EN_ATENCION' && !brigade ? (
            <Button
              variant={panel === 'close' ? 'secondary' : 'primary'}
              fullWidth
              aria-expanded={panel === 'close'}
              onClick={() => openPanel('close')}
              {...shortcut('C')}
            >
              Cerrar
            </Button>
          ) : null}
          {panel === 'close' && report.estado === 'EN_ATENCION' ? (
            <div className="sm-s03__panel">
              <label htmlFor={`${ids}-nota`}>Nota de cierre (opcional)</label>
              <QuickOptions
                label="Notas frecuentes"
                options={QUICK_CLOSE_NOTES}
                value={nota}
                onPick={setNota}
              />
              <textarea
                id={`${ids}-nota`}
                className="sm-input"
                value={nota}
                maxLength={500}
                rows={3}
                onChange={(e) => setNota(e.target.value)}
              />
              <DictateButton label="nota" onText={setNota} />
              <Button variant="primary" fullWidth disabled={busy} onClick={onClose}>
                Cerrar reporte
              </Button>
            </div>
          ) : null}

          {brigade ? null : (
            <Button
              variant="secondary"
              fullWidth
              aria-expanded={panel === 'void'}
              onClick={() => openPanel('void')}
            >
              Anular
            </Button>
          )}
          {panel === 'void' ? (
            <div className="sm-s03__panel">
              <p>Un reporte no se borra: queda registrado como anulado. ¿Por qué lo anulas?</p>
              <QuickOptions
                label="Motivo"
                options={Object.values(VOID_REASON_LABELS)}
                value={motivo ? VOID_REASON_LABELS[motivo] : ''}
                onPick={(label) =>
                  setMotivo(
                    (Object.keys(VOID_REASON_LABELS) as VoidMotive[]).find(
                      (k) => VOID_REASON_LABELS[k] === label,
                    ) ?? null,
                  )
                }
              />
              <Button variant="danger" fullWidth disabled={busy || !motivo} onClick={onVoid}>
                Anular reporte
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      {brigade ? null : <RecognizeSlot report={report} />}
    </section>
  );
}

function BackLink() {
  return (
    <Link to="/supervisor" className="sm-back-link">
      ← Volver a las alertas
    </Link>
  );
}
