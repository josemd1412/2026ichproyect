import { useState } from 'react';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
  glyph?: string;
}

export interface FilterGroup {
  name: string;
  /** `''` = Todos. */
  value: string;
  options: readonly FilterOption[];
  onChange: (value: string) => void;
}

/**
 * Filtros desplegables en la misma pantalla (sin ventana emergente): al tocar un botón, sus
 * opciones aparecen debajo y empujan la lista. Solo uno abierto a la vez.
 */
export function FilterDropdowns({ groups }: { groups: readonly FilterGroup[] }) {
  const [openName, setOpenName] = useState<string | null>(null);
  const open = groups.find((g) => g.name === openName);
  return (
    <>
      {groups.map((g) => {
        const selected = g.options.find((o) => o.value === g.value)?.label ?? 'Todos';
        return (
          <button
            key={g.name}
            type="button"
            className="sm-drop__toggle"
            aria-expanded={openName === g.name}
            onClick={() => setOpenName(openName === g.name ? null : g.name)}
          >
            <span>
              {g.name}: {selected}
            </span>
            <span aria-hidden="true">{openName === g.name ? '▴' : '▾'}</span>
          </button>
        );
      })}
      {open ? (
        <ul className="sm-drop__options" aria-label={`Opciones de ${open.name}`}>
          {[{ value: '', label: 'Todos' } as FilterOption, ...open.options].map((o) => (
            <li key={o.value}>
              <button
                type="button"
                className="sm-drop__option"
                aria-pressed={open.value === o.value}
                onClick={() => {
                  open.onChange(o.value);
                  setOpenName(null);
                }}
              >
                <span>
                  {o.glyph ? <span aria-hidden="true">{o.glyph} </span> : null}
                  {o.label}
                </span>
                {o.count === undefined ? null : <strong>{o.count}</strong>}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
