import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './components.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Ocupa todo el ancho disponible (habitual en la interfaz celular). */
  fullWidth?: boolean;
  /** Ícono decorativo antes del texto; el texto siempre está presente. */
  icon?: ReactNode;
}

/**
 * Botón táctil grande para uso con guantes (RNF-01): alto y ancho mínimos de 20 mm
 * (`--touch-min`), texto en mayúsculas condensadas y foco visible.
 * Solo admite toque simple; los gestos de mantener presionado los implementan las features.
 */
export function Button({
  variant = 'primary',
  fullWidth = false,
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = ['sm-button', `sm-button--${variant}`, fullWidth && 'sm-button--full', className]
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={classes} {...rest}>
      {icon ? (
        <span className="sm-button__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}
