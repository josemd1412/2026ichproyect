import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, StatusShape } from '../../design-system';
import type { ParsedCommand, PushToTalkResult } from '../../core/voice';
import { parseCommand } from '../../core/voice';
import { OFFLINE_SAVED_MESSAGE, PendingTag, useOfflineQueue } from '../../core/offline';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import {
  buildSummary,
  CORRECT_PROMPT,
  FINISH_FIRST,
  GENERIC_INSTRUCTION,
  HELP_ON_SEMAPHORE,
  isGenericProtocol,
  MAX_PROTOCOL_STEPS,
  moreDetailsText,
  NO_MORE_DETAILS,
  NOT_UNDERSTOOD_MESSAGE,
  REPEAT_YES_MESSAGE,
  REPROMPT_MESSAGE,
  resolveRiskType,
  RISK_LABELS,
  SEVERITY_BY_SUPERVISOR,
  SEVERITY_STATUS,
  TYPE_NOT_UNDERSTOOD,
  zoneChangedMessage,
} from './reportCopy';
import {
  askZone,
  confirmReport,
  correctReport,
  countTurn,
  discardReport,
  finishReport,
  getReportFlowDeps,
  leaveAsDraft,
  markUserActed,
  noteReprompt,
  resolveZone,
  speakPrompt,
  useReportFlow,
} from './reportFlow';
import { useSpokenText } from './spokenText';
import { EXTERNAL_PATHS, useFlowRoute } from './useFlowRoute';
import { changeSpeechRate, useReportTalk } from './useReportTalk';
import './report.css';

/** Plazo sin respuesta antes de repreguntar y, después, dejar el borrador (HU-06, criterio 6). */
export const RESPONSE_TIMEOUT_MS = 15_000;

/**
 * Corrección por campo (RF-09, CU-03): "corregir, la zona es 3" cambia solo ese campo.
 * Si falta el campo o el valor, o la zona no se reconoce, pregunta (o abre P04b).
 */
export async function applyCorrection(
  comando: Extract<ParsedCommand, { intencion: 'corregir' }>,
): Promise<void> {
  const { campo, valor } = comando;
  if (!campo) {
    countTurn();
    await speakPrompt(CORRECT_PROMPT);
    return;
  }
  switch (campo) {
    case 'zona': {
      const zone = resolveZone(valor);
      if (!zone) {
        // Zona desconocida o sin valor: opciones cerradas en P04b (guía de voz §5).
        countTurn();
        await askZone(valor ? `No encontré la zona ${valor}.` : undefined);
        return;
      }
      await correctReport({ zonaId: zone.id }, 'zona', zoneChangedMessage(zone.corto));
      return;
    }
    case 'personasAfectadas': {
      const n = Number.parseInt(valor ?? '', 10);
      if (!Number.isFinite(n) || n < 0) {
        countTurn();
        await speakPrompt('¿Cuántas personas? Dime el número.');
        return;
      }
      await correctReport({ personasAfectadas: n }, campo);
      return;
    }
    case 'ubicacion':
      if (!valor) break;
      await correctReport({ ubicacion: valor }, campo);
      return;
    case 'descripcion':
      if (!valor) break;
      await correctReport({ descripcion: valor.slice(0, 500) }, campo);
      return;
    case 'tipo': {
      const tipo = valor ? resolveRiskType(valor) : null;
      if (!tipo) {
        countTurn();
        await speakPrompt(TYPE_NOT_UNDERSTOOD);
        return;
      }
      await correctReport({ tipo }, campo);
      return;
    }
    case 'severidad':
      // La severidad la valida el supervisor (RNF-11); el operario no la cambia.
      countTurn();
      await speakPrompt(SEVERITY_BY_SUPERVISOR);
      return;
  }
  countTurn();
  await speakPrompt(CORRECT_PROMPT);
}

/**
 * P04 – Semáforo + resumen a pantalla completa (HU-04, HU-05, HU-06; RF-06 a RF-09). 📱
 *
 * Color + forma + texto (`StatusShape`), resumen grande, protocolo citado (≤ 3 pasos),
 * "Sugerido por IA", "Clasificación provisional" y botones Enviar / Corregir / Cancelar.
 * La confirmación sigue el riesgo (guía de voz §4): la implícita y la de emergencia las resuelve
 * `reportFlow`; aquí se espera "sí" o un toque, con repregunta a los 15 s.
 */
export function SemaphoreScreen() {
  const navigate = useNavigate();
  const phase = useFlowRoute();
  const draft = useReportFlow((s) => s.draft);
  const highlight = useReportFlow((s) => s.highlight);
  const busy = useReportFlow((s) => s.busy);
  const promptSeq = useReportFlow((s) => s.promptSeq);
  const userActed = useReportFlow((s) => s.userActed);
  const spoken = useSpokenText();
  const [correcting, setCorrecting] = useState(false);
  // Guardado sin señal (FE6): ya está en la cola; solo queda "Listo" o cancelarlo.
  const offline = useOfflineQueue();
  const pending = offline.isPending(draft?.report.id);

  function cancelPending(): void {
    if (draft) void offline.remove(draft.report.id);
    discardReport();
  }

  async function handlePendingCommand(comando: ParsedCommand): Promise<void> {
    switch (comando.intencion) {
      case 'confirmar':
        finishReport();
        return;
      case 'negar':
      case 'cancelar':
        cancelPending();
        return;
      case 'emergencia':
        getReportFlowDeps().output().cancel();
        navigate(EXTERNAL_PATHS.emergency);
        return;
      default:
        countTurn();
        await speakPrompt(OFFLINE_SAVED_MESSAGE);
    }
  }

  async function handleCommand(comando: ParsedCommand): Promise<void> {
    if (pending) return handlePendingCommand(comando);
    const output = getReportFlowDeps().output();
    switch (comando.intencion) {
      case 'confirmar':
        countTurn();
        await confirmReport();
        return;
      case 'repetir':
        countTurn();
        await speakPrompt(REPEAT_YES_MESSAGE);
        return;
      case 'negar':
      case 'cancelar':
        discardReport();
        return;
      case 'corregir':
        await applyCorrection(comando);
        return;
      case 'mas_detalles':
        countTurn();
        await speakPrompt(moreDetailsText(draft?.protocolo ?? null) ?? NO_MORE_DETAILS);
        return;
      case 'habla_mas_lento':
        countTurn();
        await changeSpeechRate('lento');
        return;
      case 'habla_mas_rapido':
        countTurn();
        await changeSpeechRate('rapido');
        return;
      case 'ayuda':
        countTurn();
        await speakPrompt(HELP_ON_SEMAPHORE);
        return;
      case 'emergencia':
        output.cancel();
        navigate(EXTERNAL_PATHS.emergency);
        return;
      case 'estado_reporte':
        countTurn();
        await speakPrompt(FINISH_FIRST);
        return;
      case 'texto_libre': {
        // "la zona es 3" sin decir "corregir" también corrige.
        const asCorrection = parseCommand(`corregir ${comando.texto}`);
        if (asCorrection.intencion === 'corregir' && asCorrection.campo) {
          await applyCorrection(asCorrection);
          return;
        }
        countTurn();
        await speakPrompt(NOT_UNDERSTOOD_MESSAGE);
        return;
      }
    }
  }

  const ptt = useReportTalk({
    disabled: busy || phase !== 'semaforo',
    // FE7: 2 comandos no entendidos seguidos abren P08 (HU-14, criterio 3).
    helpContext: 'P04',
    onResult: (result: PushToTalkResult) => void handleCommand(result.comando),
  });

  // Sin respuesta en 15 s: repregunta 1 vez; luego queda como borrador (salvo si es rojo).
  const silenceRef = useRef<() => void>(() => undefined);
  silenceRef.current = () => {
    const state = useReportFlow.getState();
    if (state.phase !== 'semaforo' || !state.draft) return;
    if (state.reprompts === 0) {
      noteReprompt();
      void speakPrompt(REPROMPT_MESSAGE);
      return;
    }
    if (state.draft.triage.severidad === 'rojo') void confirmReport();
    else leaveAsDraft();
  };
  const waitingAnswer =
    !!draft &&
    !pending &&
    phase === 'semaforo' &&
    !busy &&
    ptt.state === 'inactivo' &&
    (draft.confirmacion !== 'implicita' || userActed);
  useEffect(() => {
    if (!waitingAnswer) return;
    const timer = setTimeout(() => silenceRef.current(), RESPONSE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waitingAnswer, promptSeq]);

  if (!draft) return null;

  const { triage, protocolo, report } = draft;
  const status = SEVERITY_STATUS[triage.severidad];
  const generic = isGenericProtocol(protocolo);
  const steps = protocolo ? protocolo.pasosInmediatos.slice(0, MAX_PROTOCOL_STEPS) : [];
  const sending = phase === 'enviando';
  const changed = (campo: string) => (highlight === campo ? ' sm-p04__field--changed' : '');

  return (
    <section
      className={`sm-p04 sm-p04--${status}`}
      aria-labelledby="titulo-p04"
      data-screen="P04"
      data-severity={triage.severidad}
    >
      <h1 id="titulo-p04" className="sm-visually-hidden">
        Resultado del reporte
      </h1>
      <StatusShape status={status} size="full" className="sm-p04__status" />

      <div className="sm-p04__tags">
        {pending ? <PendingTag /> : <span className="sm-tag">Sugerido por IA</span>}
        {draft.provisional || report.provisional ? (
          <span className="sm-tag sm-tag--provisional">Clasificación provisional</span>
        ) : null}
      </div>

      <p className="sm-p04__summary">{buildSummary(triage)}</p>

      <dl className="sm-p04__fields">
        <div className={`sm-p04__field${changed('tipo')}`}>
          <dt>Tipo</dt>
          <dd>{RISK_LABELS[triage.tipo]}</dd>
        </div>
        <div className={`sm-p04__field${changed('zona')}`} data-field="zona">
          <dt>Zona</dt>
          <dd>
            {triage.zona ? `Zona ${triage.zona}` : 'Sin zona'}
            {highlight === 'zona' ? <span className="sm-p04__changed"> · corregido</span> : null}
          </dd>
        </div>
        {triage.ubicacion ? (
          <div className={`sm-p04__field${changed('ubicacion')}`}>
            <dt>Lugar</dt>
            <dd>{triage.ubicacion}</dd>
          </div>
        ) : null}
        {triage.personasAfectadas ? (
          <div className={`sm-p04__field${changed('personasAfectadas')}`}>
            <dt>Personas</dt>
            <dd>{triage.personasAfectadas}</dd>
          </div>
        ) : null}
      </dl>

      {protocolo ? (
        <div className="sm-p04__protocol" data-testid="protocolo">
          {generic ? (
            <p>{protocolo.pasosInmediatos[0] ?? GENERIC_INSTRUCTION}</p>
          ) : (
            <>
              <p className="sm-p04__protocol-source">Según el protocolo {protocolo.codigo}:</p>
              <ol>
                {steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </>
          )}
        </div>
      ) : null}

      <p className="sm-p04__speech" role="status" aria-live="polite" data-testid="assistant-text">
        {spoken?.texto ?? draft.mensaje}
      </p>

      {correcting ? (
        <div className="sm-p04__correct" role="group" aria-label="Corregir">
          <p>{CORRECT_PROMPT}</p>
          <Button variant="secondary" fullWidth onClick={() => void askZone()}>
            Cambiar zona
          </Button>
        </div>
      ) : null}

      {pending ? (
        <div className="sm-p04__actions">
          <Button variant="primary" icon="✓" fullWidth onClick={() => finishReport()}>
            Listo
          </Button>
          <Button variant="secondary" icon="✕" fullWidth onClick={() => cancelPending()}>
            Cancelar
          </Button>
        </div>
      ) : (
        <div className="sm-p04__actions">
          <Button
            variant="primary"
            icon="✓"
            fullWidth
            disabled={busy || sending}
            onClick={() => {
              markUserActed();
              countTurn();
              void confirmReport();
            }}
          >
            {sending ? 'Enviando…' : 'Enviar'}
          </Button>
          <Button
            variant="secondary"
            icon="✎"
            fullWidth
            disabled={busy || sending}
            onClick={() => {
              markUserActed();
              countTurn();
              setCorrecting(true);
              void speakPrompt(CORRECT_PROMPT);
            }}
          >
            Corregir
          </Button>
          <Button
            variant="secondary"
            icon="✕"
            fullWidth
            disabled={sending}
            onClick={() => discardReport()}
          >
            Cancelar
          </Button>
        </div>
      )}

      <MicIndicator active={ptt.state === 'escuchando'} hideWhenOff />
      <TalkButton
        state={ptt.state}
        bind={ptt.bind}
        size="compact"
        busy={busy}
        onPress={markUserActed}
      />
    </section>
  );
}
