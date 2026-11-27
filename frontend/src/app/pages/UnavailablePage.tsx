import { Link } from 'react-router-dom';

const MESSAGES = {
  role: {
    title: 'Esta pantalla es para otro perfil',
    lead: 'Tu perfil no tiene acceso a esta sección. Si crees que deberías verla, consulta con tu supervisor.',
  },
  platform: {
    title: 'Ábrela en una computadora',
    lead: 'Esta sección está pensada para pantallas grandes (desde 1280 px de ancho).',
  },
} as const;

export function UnavailablePage({ reason }: { reason: keyof typeof MESSAGES }) {
  const message = MESSAGES[reason];
  return (
    <section className="sm-page" aria-labelledby="titulo-no-disponible">
      <h1 id="titulo-no-disponible">{message.title}</h1>
      <p className="sm-page__lead">{message.lead}</p>
      <div className="sm-page__actions">
        <Link to="/" className="sm-button sm-button--primary">
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
