import { Button } from '../../design-system';
import type { ParsedCommand, PushToTalkResult } from '../../core/voice';
import { parseCommand } from '../../core/voice';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import {
  proposeCurrentZone,
  ZONE_NOT_FOUND,
  ZONE_QUESTION,
  zoneChangedMessage,
} from './reportCopy';
import {
  correctReport,
  countTurn,
  currentZone,
  discardReport,
  knownZones,
  resolveZone,
  speakPrompt,
  useReportFlow,
} from './reportFlow';
import type { ZoneOption } from './reportFlow';
import { useSpokenText } from './spokenText';
import { useFlowRoute } from './useFlowRoute';
import { useReportTalk } from './useReportTalk';
import './report.css';

/** Máximo de opciones cerradas (guía de voz §5). */
export const MAX_ZONE_OPTIONS = 3;

function chooseZone(zone: ZoneOption) {
  return correctReport({ zonaId: zone.id }, 'zona', zoneChangedMessage(zone.corto));
}

/**
 * P04b – Aclaración "¿En qué zona?" (HU-03 criterio 2, guía de voz §5; informe §10.1). 📱
 *
 * Propone primero la zona actual ("¿Es en zona 3, donde estás?") y muestra las zonas como
 * botones grandes. Al elegir, corrige el borrador (`PATCH`) y vuelve a P04. También acepta la
 * respuesta por voz: "sí" (la zona actual), "zona 4", "cuatro" o "cancelar".
 */
export function ClarifyScreen() {
  useFlowRoute();
  const draft = useReportFlow((s) => s.draft);
  const busy = useReportFlow((s) => s.busy);
  useReportFlow((s) => s.zones); // re-render al aprender zonas
  const spoken = useSpokenText();
  const current = currentZone();
  const options = knownZones().slice(0, MAX_ZONE_OPTIONS);

  async function handleCommand(comando: ParsedCommand) {
    switch (comando.intencion) {
      case 'confirmar':
        if (current) {
          await chooseZone(current);
          return;
        }
        break;
      case 'cancelar':
        discardReport();
        return;
      case 'negar':
        countTurn();
        await speakPrompt(`${ZONE_QUESTION} Elige en la pantalla.`);
        return;
      case 'corregir': {
        const zone = comando.campo === 'zona' || !comando.campo ? resolveZone(comando.valor) : null;
        if (zone) {
          await chooseZone(zone);
          return;
        }
        break;
      }
      case 'texto_libre': {
        const asZone = parseCommand(`corregir la zona es ${comando.texto}`);
        const zone =
          resolveZone(comando.texto) ??
          (asZone.intencion === 'corregir' ? resolveZone(asZone.valor) : null);
        if (zone) {
          await chooseZone(zone);
          return;
        }
        break;
      }
      default:
        break;
    }
    countTurn();
    await speakPrompt(ZONE_NOT_FOUND);
  }

  const ptt = useReportTalk({
    disabled: busy,
    onResult: (result: PushToTalkResult) => void handleCommand(result.comando),
  });

  if (!draft) return null;

  return (
    <section className="sm-page sm-p04b" aria-labelledby="titulo-p04b" data-screen="P04b">
      <h1 id="titulo-p04b">{ZONE_QUESTION}</h1>
      {current ? <p className="sm-p04b__proposal">{proposeCurrentZone(current.corto)}</p> : null}
      <p className="sm-notice sm-notice--quiet" role="status" aria-live="polite">
        {spoken?.texto ?? draft.mensaje}
      </p>

      <div className="sm-p04b__options" role="group" aria-label="Zonas">
        {options.map((zone) => (
          <Button
            key={zone.id}
            variant={zone.id === current?.id ? 'primary' : 'secondary'}
            fullWidth
            disabled={busy}
            onClick={() => {
              void chooseZone(zone);
            }}
          >
            {zone.id === current?.id ? `${zone.nombre} · donde estás` : zone.nombre}
          </Button>
        ))}
      </div>

      <MicIndicator active={ptt.state === 'escuchando'} hideWhenOff />
      <TalkButton state={ptt.state} bind={ptt.bind} size="compact" busy={busy} />

      <Button variant="secondary" icon="✕" fullWidth onClick={() => discardReport()}>
        Cancelar
      </Button>
    </section>
  );
}
