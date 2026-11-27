import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../design-system';
import { useSessionStore } from '../../core/store';
import { pickBackchannel } from '../../content/microcopy/backchannel';
import type { PushToTalkResult } from '../../core/voice';
import { EmergencyHoldButton } from './components/EmergencyHoldButton';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import { startEmergency } from './emergency';
import { EMERGENCY_HOLD_RELEASED } from './emergencyCopy';
import { buildGreeting } from './greeting';
import type { MyReportsLocationState } from './P07MyReports';
import { ListeningView } from './P03Listening';
import { NO_REPORT_IN_PROGRESS } from './reportCopy';
import { clearNotice, getReportFlowDeps, submitReport, useReportFlow } from './reportFlow';
import { useSpokenText } from './spokenText';
import { EXTERNAL_PATHS, useFlowRoute } from './useFlowRoute';
import { useOperatorAcks } from './useOperatorAcks';
import { changeSpeechRate, useReportTalk } from './useReportTalk';
import { useZoneCatalogLoader } from './zoneCatalog';
import './report.css';

/**
 * P02 – Principal "Mantén para hablar" (HU-02, RF-03, RF-04; informe §10.1 y §10.3). 📱
 *
 * Botón gigante (≥ 50 % de la pantalla), zona, turno y red en la cabecera del `MobileShell`,
 * micrófono visible, saludo y última frase del asistente como texto, y accesos a Ayuda (FE7) y
 * Emergencia (FE5). Mientras se escucha o procesa muestra P03 sobre el mismo botón.
 */
export function MainScreen() {
  const navigate = useNavigate();
  const phase = useFlowRoute();
  const transcript = useReportFlow((s) => s.transcript);
  const notice = useReportFlow((s) => s.notice);
  const user = useSessionStore((s) => s.user);
  const sala = useSessionStore((s) => s.sala);
  const spoken = useSpokenText();
  const processing = phase === 'procesando';
  const [holdNote, setHoldNote] = useState<string | null>(null);

  // FE5: catálogo de zonas (`registerZones`) y acuses del operario mientras la app está abierta.
  useZoneCatalogLoader();
  useOperatorAcks();

  /** Emergencia sin confirmación (HU-07): mantener 2 s o decir "emergencia". */
  function triggerEmergency(texto: string | null) {
    getReportFlowDeps().output().cancel();
    setHoldNote(null);
    void startEmergency({ texto });
    navigate(EXTERNAL_PATHS.emergency);
  }

  function handleResult({ comando, texto }: PushToTalkResult) {
    const output = getReportFlowDeps().output();
    switch (comando.intencion) {
      case 'texto_libre':
        void submitReport(comando.texto);
        return;
      case 'emergencia':
        triggerEmergency(texto);
        return;
      case 'ayuda':
        output.cancel();
        navigate(EXTERNAL_PATHS.help);
        return;
      case 'estado_reporte': {
        output.cancel();
        const state: MyReportsLocationState = { readStatus: true };
        navigate(EXTERNAL_PATHS.myReports, { state });
        return;
      }
      case 'habla_mas_lento':
        void changeSpeechRate('lento');
        return;
      case 'habla_mas_rapido':
        void changeSpeechRate('rapido');
        return;
      default:
        // "sí", "cancelar", "corregir…" sin un reporte en curso.
        void output.speak(NO_REPORT_IN_PROGRESS);
    }
  }

  const ptt = useReportTalk({
    disabled: processing,
    // FE7: 2 comandos no entendidos seguidos abren P08 (HU-14, criterio 3).
    helpContext: 'P02',
    // Primera respuesta audible ≤ 700 ms, sin esperar al backend (RNF-05, guía de voz §1.1).
    onRelease: () => void getReportFlowDeps().output().speak(pickBackchannel()),
    onResult: handleResult,
  });

  const listening = ptt.state === 'escuchando';
  const showP03 = listening || ptt.state === 'procesando' || processing;
  const greeting = user ? buildGreeting(user, sala) : null;
  const status = notice ?? spoken?.texto ?? greeting;

  return (
    <section
      className={`sm-p02${listening ? ' sm-p02--listening' : ''}${processing ? ' sm-p02--processing' : ''}`}
      aria-labelledby="titulo-p02"
      data-screen="P02"
    >
      <h1 id="titulo-p02" className="sm-visually-hidden">
        Reportar un riesgo
      </h1>
      <div className="sm-p02__top">
        <MicIndicator active={listening} />
        {status && !showP03 ? (
          <p
            className="sm-p02__speech"
            role="status"
            aria-live="polite"
            data-testid="assistant-text"
          >
            {status}
          </p>
        ) : null}
      </div>

      {showP03 ? (
        <ListeningView
          mode={listening ? 'escuchando' : 'procesando'}
          transcript={listening ? ptt.partial : (transcript ?? ptt.partial)}
        />
      ) : null}

      <TalkButton
        state={ptt.state}
        bind={ptt.bind}
        size="hero"
        busy={processing}
        onPress={clearNotice}
      />
      <p id="sm-talk-hint" className="sm-p02__hint">
        Mantén presionado mientras hablas. Suelta para enviar.
      </p>

      <div className="sm-p02__aux">
        {/* Hueco para P08 (FE7). */}
        <Button
          variant="secondary"
          icon="?"
          data-slot="ayuda"
          onClick={() => navigate(EXTERNAL_PATHS.help)}
        >
          Ayuda
        </Button>
        {/* P06 (FE5): mantener 2 s con anillo de progreso; soltar antes no envía nada. */}
        <EmergencyHoldButton
          onComplete={() => triggerEmergency(null)}
          onCancel={() => setHoldNote(EMERGENCY_HOLD_RELEASED)}
        />
      </div>
      {holdNote ? (
        <p className="sm-hold-note" role="status" aria-live="polite">
          {holdNote}
        </p>
      ) : null}
    </section>
  );
}
