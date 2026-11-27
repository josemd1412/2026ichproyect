import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { pickPhrase } from '../../content/microcopy/catalog';
import {
  HELP_AI_DISCLOSURE,
  HELP_ASK_SUPERVISOR_LABEL,
  HELP_BACK_LABEL,
  HELP_CARDS_LEAD,
  HELP_EXAMPLES,
  HELP_EXAMPLES_LEAD,
  HELP_OFFER_NO_LABEL,
  HELP_OFFER_YES_LABEL,
  HELP_SENDING_LABEL,
  HELP_TALK_HINT,
  HELP_TITLE,
  RISK_CARDS,
  helpSpeech,
} from '../../content/microcopy/help';
import type { RiskCard } from '../../content/microcopy/help';
import type { PushToTalkResult } from '../../core/voice';
import { Button } from '../../design-system';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import type { MyReportsLocationState } from './P07MyReports';
import { helpContextFrom } from './P08Help.paths';
import type { HelpLocationState } from './P08Help.paths';
import { RiskCardIcon } from './P08RiskCardIcon';
import {
  detectsFrustration,
  dismissOffer,
  markHelpShown,
  noteMiss,
  noteUnderstood,
  offerSupervisor,
  requestSupervisorHelp,
  useHelpFlow,
} from './P08helpState';
import { applyCorrection } from './P04Semaphore';
import {
  confirmReport,
  correctReport,
  discardReport,
  getReportFlowDeps,
  submitReport,
  useReportFlow,
} from './reportFlow';
import { useSpokenText } from './spokenText';
import { EXTERNAL_PATHS, pathForPhase, REPORT_PATHS } from './useFlowRoute';
import { changeSpeechRate, useReportTalk } from './useReportTalk';
import './P08help.css';
import './report.css';

/**
 * P08 – Ayuda contextual (HU-14, RF-19, CU-06; informe §10.1 y §10.3 Flujo 4). 📱
 *
 * - Lee 3 ejemplos de comandos para la pantalla de origen (`?desde=P04`), precedidos de "Soy
 *   Safe, tu asistente de IA" (transparencia, guía de voz §9).
 * - Debajo, 6 tarjetas de riesgo (≥ 76 px, separación ≥ 32 px): elegir una inicia el reporte con
 *   ese tipo (CU-06 4a) o, si hay un reporte en curso, corrige su tipo.
 * - Derivación a una persona (CU-06 4b): si vuelve a fallar o hay frustración, pregunta
 *   "¿Quieres que avise a tu supervisor?" y, con "sí" o el botón, llama a `POST /rooms/me/help`.
 */
export function HelpScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const context = helpContextFrom(location.search);
  const arrival = (location.state as HelpLocationState | null) ?? {};
  const offer = useHelpFlow((s) => s.offer);
  const sending = useHelpFlow((s) => s.sending);
  const phase = useReportFlow((s) => s.phase);
  const draft = useReportFlow((s) => s.draft);
  const spoken = useSpokenText();
  const [result, setResult] = useState<string | null>(null);
  const inReport = draft !== null && (phase === 'semaforo' || phase === 'aclaracion');

  const speak = (texto: string) => void getReportFlowDeps().output().speak(texto);

  function readExamples(prefix?: string) {
    speak([prefix, HELP_AI_DISCLOSURE, helpSpeech(context)].filter(Boolean).join(' '));
  }

  function askSupervisor() {
    offerSupervisor();
    setResult(null);
    speak(pickPhrase('derivacionPregunta'));
  }

  // Al llegar: ejemplos (con "Te muestro unas opciones." si se abrió sola) o la derivación.
  useEffect(() => {
    markHelpShown();
    if (arrival.offer) askSupervisor();
    else readExamples(arrival.auto ? pickPhrase('noEntendioOtraVez') : undefined);
    return () => dismissOffer();
    // Solo al entrar a P08 (cada navegación crea una entrada nueva).
  }, [location.key]);

  async function sendHelp() {
    const { ok, mensaje } = await requestSupervisorHelp();
    if (!mensaje) return;
    if (ok) getReportFlowDeps().feedback.vibrate('doble');
    setResult(mensaje);
    speak(mensaje);
  }

  function decline() {
    dismissOffer();
    const mensaje = pickPhrase('derivacionRechazada');
    setResult(mensaje);
    speak(mensaje);
  }

  function back() {
    navigate(inReport ? pathForPhase(phase) : REPORT_PATHS.main);
  }

  /** Empieza un reporte nuevo con lo dicho o con el texto base de la tarjeta. */
  function startReport(texto: string) {
    noteUnderstood();
    navigate(REPORT_PATHS.main);
    void submitReport(texto);
  }

  function chooseCard(card: RiskCard) {
    if (!card.tipo || !card.seed) {
      // "Hablar": vuelve al botón de voz.
      back();
      speak(HELP_TALK_HINT);
      return;
    }
    if (inReport) {
      // Reporte en curso (llegó desde P04): la tarjeta corrige el tipo.
      noteUnderstood();
      void correctReport({ tipo: card.tipo }, 'tipo');
      navigate(pathForPhase(phase));
      return;
    }
    startReport(card.seed);
  }

  function handleResult({ comando, texto }: PushToTalkResult) {
    const output = getReportFlowDeps().output();
    if (comando.intencion === 'emergencia') {
      output.cancel();
      navigate(EXTERNAL_PATHS.emergency);
      return;
    }
    if (useHelpFlow.getState().offer) {
      if (comando.intencion === 'confirmar') {
        void sendHelp();
        return;
      }
      if (comando.intencion === 'negar' || comando.intencion === 'cancelar') {
        decline();
        return;
      }
    }
    if (detectsFrustration(texto)) {
      askSupervisor();
      return;
    }
    switch (comando.intencion) {
      case 'ayuda':
        readExamples();
        return;
      case 'estado_reporte': {
        const state: MyReportsLocationState = { readStatus: true };
        navigate(EXTERNAL_PATHS.myReports, { state });
        return;
      }
      case 'habla_mas_lento':
      case 'habla_mas_rapido':
        void changeSpeechRate(comando.intencion === 'habla_mas_lento' ? 'lento' : 'rapido');
        return;
      case 'texto_libre':
        if (!inReport && comando.texto.trim()) {
          startReport(comando.texto);
          return;
        }
        break;
      case 'confirmar':
        if (inReport && phase === 'semaforo') {
          noteUnderstood();
          navigate(REPORT_PATHS.semaphore);
          void confirmReport();
          return;
        }
        break;
      case 'negar':
      case 'cancelar':
        if (inReport) {
          noteUnderstood();
          navigate(REPORT_PATHS.main);
          discardReport();
          return;
        }
        break;
      case 'corregir':
        if (inReport && comando.campo) {
          noteUnderstood();
          navigate(pathForPhase(phase));
          void applyCorrection(comando);
          return;
        }
        break;
    }
    // Volvió a fallar después de la ayuda (HU-14, criterio 4).
    if (noteMiss() === 'offer-supervisor') askSupervisor();
    else readExamples();
  }

  const ptt = useReportTalk({ disabled: sending, onResult: handleResult });

  return (
    <section className="sm-page sm-p08" aria-labelledby="titulo-p08" data-screen="P08">
      <h1 id="titulo-p08">{HELP_TITLE}</h1>
      <p className="sm-p08__ai">{HELP_AI_DISCLOSURE}</p>

      <h2 className="sm-p08__lead">{HELP_EXAMPLES_LEAD}</h2>
      <ul className="sm-p08__examples" data-testid="help-examples">
        {HELP_EXAMPLES[context].map((example) => (
          <li key={example}>“{example}”</li>
        ))}
      </ul>

      {offer ? (
        <div className="sm-p08__offer" role="group" aria-labelledby="sm-p08-offer">
          <p id="sm-p08-offer">{pickOfferQuestion()}</p>
          <Button
            variant="primary"
            icon="✓"
            fullWidth
            disabled={sending}
            onClick={() => void sendHelp()}
          >
            {sending ? HELP_SENDING_LABEL : HELP_OFFER_YES_LABEL}
          </Button>
          <Button
            variant="secondary"
            icon="✕"
            fullWidth
            disabled={sending}
            onClick={() => decline()}
          >
            {HELP_OFFER_NO_LABEL}
          </Button>
        </div>
      ) : null}

      {result ? (
        <p className="sm-p08__result" role="status" aria-live="polite" data-testid="help-result">
          {result}
        </p>
      ) : null}

      <h2 className="sm-p08__lead">{HELP_CARDS_LEAD}</h2>
      <ul className="sm-p08__cards" aria-label="Tarjetas de riesgo">
        {RISK_CARDS.map((card) => (
          <li key={card.label}>
            <button
              type="button"
              className={`sm-p08__card${card.tipo ? '' : ' sm-p08__card--talk'}`}
              data-risk={card.tipo ?? 'hablar'}
              onClick={() => chooseCard(card)}
            >
              <RiskCardIcon icon={card.icon} />
              <span>{card.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {spoken ? (
        <p className="sm-p08__speech" role="status" aria-live="polite" data-testid="assistant-text">
          {spoken.texto}
        </p>
      ) : null}

      <div className="sm-p08__actions">
        {!offer ? (
          <Button
            variant="secondary"
            icon="☎"
            fullWidth
            disabled={sending}
            onClick={() => void sendHelp()}
          >
            {sending ? HELP_SENDING_LABEL : HELP_ASK_SUPERVISOR_LABEL}
          </Button>
        ) : null}
        <Button variant="secondary" icon="←" fullWidth onClick={back}>
          {HELP_BACK_LABEL}
        </Button>
      </div>

      <MicIndicator active={ptt.state === 'escuchando'} hideWhenOff />
      <TalkButton state={ptt.state} bind={ptt.bind} size="compact" busy={sending} />
    </section>
  );
}

/** La pregunta de derivación es fija (HU-14, criterio 4). */
function pickOfferQuestion(): string {
  return pickPhrase('derivacionPregunta');
}
