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
 * opciones aparecen debajo de él, con su mismo ancho, y empujan la lista. Los dos pueden estar abiertos a la
 * vez; al elegir una opción se cierra solo ese.
 */
export function FilterDropdowns({ groups }: { groups: readonly FilterGroup[] }) {
  const [openNames, setOpenNames] = useState<ReadonlySet<string>>(new Set());
  const setOpen = (name: string, open: boolean) =>
    setOpenNames((prev) => {
      const next = new Set(prev);
      if (open) next.add(name);
      else next.delete(name);
      return next;
    });
  return (
    <>
      {groups.map((g) => {
        const isOpen = openNames.has(g.name);
        const selected = g.options.find((o) => o.value === g.value)?.label ?? 'Todos';
        return (
          <div key={g.name} className="sm-drop">
            <button
              type="button"
              className="sm-drop__toggle"
              aria-expanded={isOpen}
              onClick={() => setOpen(g.name, !isOpen)}
            >
              <span>
                {g.name}: {selected}
              </span>
              <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
            </button>
            {isOpen ? (
              <ul className="sm-drop__options" aria-label={`Opciones de ${g.name}`}>
                {[{ value: '', label: 'Todos' } as FilterOption, ...g.options].map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      className="sm-drop__option"
                      aria-pressed={g.value === o.value}
                      onClick={() => {
                        g.onChange(o.value);
                        setOpen(g.name, false);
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
          </div>
        );
      })}
    </>
  );
}
