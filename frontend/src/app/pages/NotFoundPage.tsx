import { Link } from 'react-router-dom';

/** 404 amable: explica qué pasó y ofrece una salida clara, sin culpar ni alarmar (§8.3). */
export function NotFoundPage() {
  return (
    <section className="sm-page" aria-labelledby="titulo-404">
      <h1 id="titulo-404">No encontramos esta pantalla</h1>
      <p className="sm-page__lead">
        Puede que el enlace haya cambiado o que la pantalla aún no esté disponible. Tus reportes no
        se han perdido.
      </p>
      <div className="sm-page__actions">
        <Link to="/" className="sm-button sm-button--primary">
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
