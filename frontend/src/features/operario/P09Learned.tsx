import { useEffect, useState } from 'react';
import type { Profile, RecognitionsResponse, VocabTerm } from '@safemine/shared';
import { api, toFriendlyMessage } from '../../core/api';
import { savePreferences } from '../../core/store';
import { Button } from '../../design-system';
import {
  BADGES_EMPTY,
  BADGES_LOADING,
  BADGES_TITLE,
  EMOTIONS_DELETE_LABEL,
  EMOTIONS_DELETED,
  EMOTIONS_TITLE,
  LEARNED_EMPTY,
  LEARNED_LOADING,
  LEARNED_TITLE,
  LEARNED_UNAVAILABLE,
  emotionsCountLabel,
  learnedDeleteLabel,
  learnedDeletedMessage,
  streakLabel,
  supervisorRecognitionsLabel,
} from '../../content/microcopy/recognition';
import './recognition.css';

/**
 * Secciones de P09 de FE7 (memoria persistente con control del usuario, guía de voz §5 y §9;
 * Ley 29733): "Lo que aprendí de ti" (HU-11 criterio 4), "Mis insignias" (HU-13, HU-18
 * criterio 2) y el borrado de las emociones registradas (HU-12, RNF-09).
 */

type Load<T> = { status: 'cargando' } | { status: 'listo'; data: T } | { status: 'sin_datos' };

/** "Lo que aprendí de ti": `GET /api/me/vocab` con un botón para borrar cada término. */
export function LearnedWords() {
  const [state, setState] = useState<Load<VocabTerm[]>>({ status: 'cargando' });
  const [message, setMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .call('listMyVocab')
      .then(({ terms }) => alive && setState({ status: 'listo', data: terms }))
      .catch(() => alive && setState({ status: 'sin_datos' }));
    return () => {
      alive = false;
    };
  }, []);

  async function remove(term: VocabTerm) {
    setDeleting(term.id);
    try {
      await api.call('deleteMyVocab', { params: { id: term.id } });
      setState((s) =>
        s.status === 'listo'
          ? { status: 'listo', data: s.data.filter((t) => t.id !== term.id) }
          : s,
      );
      setMessage(learnedDeletedMessage(term.termino));
    } catch (failure) {
      setMessage(toFriendlyMessage(failure));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <section className="sm-learned" aria-labelledby="titulo-aprendido">
      <h2 id="titulo-aprendido">{LEARNED_TITLE}</h2>
      {state.status === 'cargando' ? <p className="sm-page__lead">{LEARNED_LOADING}</p> : null}
      {state.status === 'sin_datos' ? <p className="sm-page__lead">{LEARNED_UNAVAILABLE}</p> : null}
      {state.status === 'listo' && state.data.length === 0 ? (
        <p className="sm-page__lead">{LEARNED_EMPTY}</p>
      ) : null}
      {state.status === 'listo' && state.data.length > 0 ? (
        <ul className="sm-learned__list" aria-label={LEARNED_TITLE}>
          {state.data.map((term) => (
            <li key={term.id} className="sm-learned__item">
              <span className="sm-learned__term">
                <strong>{term.termino}</strong>
                {term.normalizado !== term.termino ? (
                  <span className="sm-page__lead"> → {term.normalizado}</span>
                ) : null}
              </span>
              <Button
                variant="secondary"
                icon="✕"
                aria-label={learnedDeleteLabel(term.termino)}
                disabled={deleting === term.id}
                onClick={() => void remove(term)}
              >
                Borrar
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {message ? (
        <p className="sm-notice sm-notice--quiet" role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
    </section>
  );
}

/** "Mis insignias": racha semanal, insignias con su descripción y reconocimientos recibidos. */
export function MyBadges() {
  const [state, setState] = useState<Load<RecognitionsResponse>>({ status: 'cargando' });

  useEffect(() => {
    let alive = true;
    api
      .call('myRecognitions')
      .then((data) => alive && setState({ status: 'listo', data }))
      .catch(() => alive && setState({ status: 'sin_datos' }));
    return () => {
      alive = false;
    };
  }, []);

  // Sin datos (sin red) no se muestra nada: nunca un mensaje de culpa (HU-13, criterio 4).
  if (state.status === 'sin_datos') return null;

  return (
    <section className="sm-badges" aria-labelledby="titulo-insignias">
      <h2 id="titulo-insignias">{BADGES_TITLE}</h2>
      {state.status === 'cargando' ? <p className="sm-page__lead">{BADGES_LOADING}</p> : null}
      {state.status === 'listo' ? <BadgeList data={state.data} /> : null}
    </section>
  );
}

function BadgeList({ data }: { data: RecognitionsResponse }) {
  const streak = streakLabel(data.racha);
  const fromSupervisor = data.reconocimientos.filter((r) => r.tipo === 'supervisor').length;
  return (
    <>
      {streak ? <p className="sm-badges__streak">{streak}</p> : null}
      {data.insignias.length === 0 ? (
        <p className="sm-page__lead">{BADGES_EMPTY}</p>
      ) : (
        <ul className="sm-badges__list" aria-label={BADGES_TITLE}>
          {data.insignias.map((badge) => (
            <li key={badge.id} className="sm-badges__item">
              <svg className="sm-badge-new__shield" viewBox="0 0 48 56" aria-hidden="true">
                <path d="M24 3 L44 10 V26 C44 40 35 49 24 53 C13 49 4 40 4 26 V10 Z" />
              </svg>
              <span>
                <strong>{badge.nombre}</strong>
                <span className="sm-page__lead"> {badge.descripcion}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {fromSupervisor > 0 ? (
        <p className="sm-page__lead">{supervisorRecognitionsLabel(fromSupervisor)}</p>
      ) : null}
    </>
  );
}

/** Borrado de las emociones registradas (`borrarEmociones`, RNF-09, Ley 29733). */
export function EmotionsControl({ profile }: { profile: Profile }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function erase() {
    setBusy(true);
    try {
      await savePreferences({ borrarEmociones: true });
      setMessage(EMOTIONS_DELETED);
    } catch (failure) {
      setMessage(toFriendlyMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sm-emotions" aria-labelledby="titulo-emociones">
      <h2 id="titulo-emociones">{EMOTIONS_TITLE}</h2>
      <p className="sm-page__lead">{emotionsCountLabel(profile.emociones.length)}</p>
      <Button variant="secondary" fullWidth disabled={busy} onClick={() => void erase()}>
        {EMOTIONS_DELETE_LABEL}
      </Button>
      {message ? (
        <p className="sm-notice sm-notice--quiet" role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
    </section>
  );
}
