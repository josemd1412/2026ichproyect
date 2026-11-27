import { useId } from 'react';
import type { ReactNode } from 'react';

export interface DataColumn {
  header: string;
  /** Alinea a la derecha (números). */
  numeric?: boolean;
}

export interface DataTableProps {
  caption: string;
  columns: readonly DataColumn[];
  rows: readonly (readonly ReactNode[])[];
}

/** Tabla de datos simple con encabezados de columna y de fila (la primera celda de cada fila). */
export function DataTable({ caption, columns, rows }: DataTableProps) {
  return (
    <table className="sm-hse-table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.header} scope="col" className={c.numeric ? 'sm-hse-num' : undefined}>
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) =>
              j === 0 ? (
                <th key={j} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={j} className={columns[j]?.numeric ? 'sm-hse-num' : undefined}>
                  {cell}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface ChartFigureProps {
  title: string;
  /** Resumen en una o dos frases para el lector de pantalla (qué muestra y el dato principal). */
  description: string;
  /** Datos del gráfico como tabla alternativa (se abre con "Ver tabla de datos"). */
  table: Omit<DataTableProps, 'caption'>;
  /** Dibujo del gráfico. Recibe los ids del título y la descripción para enlazarlos al SVG. */
  children: (labels: { titleId: string; descId: string }) => ReactNode;
  className?: string;
}

/**
 * Marco accesible de cada gráfico de H01 (WCAG 1.1.1 y 1.3.1): título visible, descripción para
 * el lector de pantalla enlazada al SVG (`role="img"`, `aria-labelledby` y `aria-describedby`) y
 * la tabla de datos alternativa dentro de un `<details>`, navegable con teclado.
 */
export function ChartFigure({ title, description, table, children, className }: ChartFigureProps) {
  const base = useId();
  const titleId = `${base}-titulo`;
  const descId = `${base}-desc`;
  return (
    <figure
      className={['sm-hse-chart', className].filter(Boolean).join(' ')}
      aria-labelledby={titleId}
    >
      <h3 id={titleId}>{title}</h3>
      <p id={descId} className="sm-visually-hidden">
        {description}
      </p>
      {children({ titleId, descId })}
      <details className="sm-hse-chart__data">
        <summary>Ver tabla de datos</summary>
        <DataTable caption={title} {...table} />
      </details>
    </figure>
  );
}
