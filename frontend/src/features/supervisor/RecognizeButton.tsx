import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { Badge, Report } from '@safemine/shared';
import { api, toFriendlyMessage } from '../../core/api';
import { vibrate } from '../../core/feedback';
import { Button } from '../../design-system';
import {
  OPERATOR_BADGES_EMPTY,
  OPERATOR_BADGES_TITLE,
  RECOGNIZABLE_STATES,
  RECOGNIZE_ANONYMOUS_DONE,
  RECOGNIZE_DONE,
  RECOGNIZE_HINT,
  RECOGNIZE_LABEL,
  RECOGNIZE_SENDING,
  RECOGNIZED_LABEL,
} from '../../content/microcopy/recognition';

/**
 * Botón "Reconocer" de S03 (HU-18, CU-08; RF-18). 📱 💻
 *
 * `POST /api/reports/:id/recognize` (BE10). El servidor es idempotente por supervisor y reporte
 * (responde con `x-idempotent-replay` si ya existía): en ambos casos el botón queda deshabilitado
 * como "Reconocido". Este equipo recuerda los reportes ya reconocidos durante la sesión. Debajo se
 * ven las insignias del operario (HU-18, criterio 2), salvo que el reporte sea anónimo.
 */

interface RecognizedState {
  ids: Record<string, true>;
}

export const useRecognized = create<RecognizedState>()(() => ({ ids: {} }));

/** Tests. */
export function resetRecognized(): void {
  useRecognized.setState({ ids: {} });
}

export function canRecognize(report: Pick<Report, 'estado'>): boolean {
  return (RECOGNIZABLE_STATES as readonly string[]).includes(report.estado);
}

export function RecognizeButton({ report }: { report: Report }) {
  const recognized = useRecognized((s) => Boolean(s.ids[report.id]));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function recognize() {
    setBusy(true);
    setMessage(null);
    try {
      await api.call('recognizeReport', { params: { id: report.id }, body: {} });
      useRecognized.setState((s) => ({ ids: { ...s.ids, [report.id]: true } }));
      vibrate('doble');
      setMessage(report.autorId ? RECOGNIZE_DONE : RECOGNIZE_ANONYMOUS_DONE);
    } catch (failure) {
      setMessage(toFriendlyMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="sm-s03__recognize sm-recognize"
      data-slot="reconocer"
      data-report-id={report.id}
    >
      <Button
        variant="primary"
        icon={recognized ? '✓' : '★'}
        fullWidth
        disabled={recognized || busy}
        aria-describedby={`sm-recognize-hint-${report.id}`}
        onClick={() => void recognize()}
      >
        {recognized ? RECOGNIZED_LABEL : busy ? RECOGNIZE_SENDING : RECOGNIZE_LABEL}
      </Button>
      <p id={`sm-recognize-hint-${report.id}`} className="sm-recognize__hint">
        {RECOGNIZE_HINT}
      </p>
      {message ? (
        <p className="sm-recognize__message" role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
      {report.autorId && !report.anonimo ? (
        <OperatorBadges userId={report.autorId} refreshKey={recognized} />
      ) : null}
    </div>
  );
}

/** Insignias del operario autor (`GET /api/users/:id/recognitions`, HU-18 criterio 2). */
function OperatorBadges({ userId, refreshKey }: { userId: string; refreshKey: boolean }) {
  const [badges, setBadges] = useState<Badge[] | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .call('userRecognitions', { params: { id: userId } })
      .then((res) => alive && setBadges(res.insignias))
      .catch(() => alive && setBadges(null));
    return () => {
      alive = false;
    };
  }, [userId, refreshKey]);

  if (!badges) return null;
  return (
    <section className="sm-recognize__badges" aria-label={OPERATOR_BADGES_TITLE}>
      <h2>{OPERATOR_BADGES_TITLE}</h2>
      {badges.length === 0 ? (
        <p>{OPERATOR_BADGES_EMPTY}</p>
      ) : (
        <ul>
          {badges.map((badge) => (
            <li key={badge.id}>
              <strong>{badge.nombre}</strong> · {badge.descripcion}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
