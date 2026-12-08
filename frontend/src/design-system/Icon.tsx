/**
 * Ícono SVG de `public/icons/`. Se pinta como máscara para que tome el color del texto
 * (`currentColor`) en cualquier tema. Es decorativo: el nombre accesible lo da quien lo usa.
 */
export function Icon({ src }: { src: string }) {
  const mask = `url(${src})`;
  return (
    <span
      className="sm-icon"
      aria-hidden="true"
      data-icon={src}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    />
  );
}

export const ICONS = {
  mic: '/icons/microfono/mic.svg',
  micFill: '/icons/microfono/mic-fill.svg',
  menu: '/icons/general/list.svg',
  toggleOn: '/icons/general/toggle2-on.svg',
  toggleOff: '/icons/general/toggle2-off.svg',
} as const;
