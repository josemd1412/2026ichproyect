/**
 * Exportación CSV de los reportes de un rango (BE11, RF-24, HU-19 criterio 2).
 *
 * Formato pensado para Excel en español:
 * - separador `;` (Excel con configuración regional hispana usa `;` como separador de listas);
 * - fin de línea CRLF y BOM UTF-8 al inicio, para que las tildes y la ñ se vean bien;
 * - una fila por reporte con todos sus campos; los eventos y las acciones correctivas van resumidos
 *   en columnas (conteo + texto `|`-separado), así el archivo es una sola tabla fácil de filtrar;
 * - campos con `;`, `,`, comillas o saltos de línea van entre comillas dobles, con las comillas
 *   internas duplicadas (RFC 4180);
 * - los textos libres que empiezan con `=`, `+`, `-` o `@` se prefijan con `'` para que Excel no
 *   los ejecute como fórmula (inyección CSV).
 *
 * Anonimato (RF-27): el reporte anónimo lo es para la sala, no para HSE. HSE ve la identidad del
 * autor y la columna `anonimo` indica que el reporte se envió como anónimo. Para cualquier otro rol
 * (por ejemplo, admin) la identidad del autor de un reporte anónimo se deja vacía.
 */
import type { Role } from '@safemine/shared';
import type { Period } from './period';
import {
  ackSeconds,
  classifiedByRules,
  closeMinutes,
  currentSeverity,
  NO_SHIFT,
  NO_ZONE,
  type LoadedReport,
} from './service';

export const CSV_SEPARATOR = ';';
export const CSV_BOM = '﻿';
const EOL = '\r\n';

type Cell = string | number | boolean | Date | null | undefined;

/** Valor de una celda como texto (sin escapar). */
function cellText(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'boolean') return value ? 'sí' : 'no';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return value;
}

/** Escapa una celda según RFC 4180 y neutraliza fórmulas en textos libres. */
export function escapeCsvCell(value: Cell): string {
  let text = cellText(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;,"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvLine(cells: readonly Cell[]): string {
  return cells.map(escapeCsvCell).join(CSV_SEPARATOR);
}

/** Columnas del CSV, en orden. */
export const CSV_COLUMNS = [
  'id',
  'clientId',
  'creadoEn',
  'enviadoEn',
  'cerradoEn',
  'actualizadoEn',
  'estado',
  'zona',
  'sala',
  'turno',
  'tipo',
  'ubicacion',
  'descripcion',
  'transcripcion',
  'personasAfectadas',
  'equipo',
  'severidadIA',
  'severidadFinal',
  'severidadVigente',
  'coincideIA',
  'confianza',
  'fuenteTriage',
  'provisional',
  'clasificadoPorReglas',
  'emergencia',
  'anonimo',
  'autorId',
  'autorCodigo',
  'autorNombre',
  'protocolo',
  'fotoUrl',
  'tiempoAcuseS',
  'tiempoCierreMin',
  'numEventos',
  'eventos',
  'numAcciones',
  'acciones',
] as const;

function eventSummary(report: LoadedReport['row']): string {
  return report.eventos
    .map((e) => {
      const actor = e.actor ? ` (${e.actor.codigo})` : ' (sistema)';
      const nota = e.nota ? `: ${e.nota}` : '';
      return `${e.en.toISOString()} ${e.deEstado ?? '∅'}→${e.aEstado}${actor}${nota}`;
    })
    .join(' | ');
}

function actionSummary(report: LoadedReport['row']): string {
  return report.acciones
    .map((a) => {
      const plazo = a.plazo ? `, plazo ${a.plazo.toISOString()}` : '';
      return `${a.accion} — ${a.responsable} [${a.estado}${plazo}]`;
    })
    .join(' | ');
}

function reportCells(report: LoadedReport, viewerRole: Role): Cell[] {
  const { row, turno } = report;
  const verAutor = !row.anonimo || viewerRole === 'hse';
  const vigente = currentSeverity(row);
  const values: Record<(typeof CSV_COLUMNS)[number], Cell> = {
    id: row.id,
    clientId: row.clientId,
    creadoEn: row.creadoEn,
    enviadoEn: row.enviadoEn,
    cerradoEn: row.cerradoEn,
    actualizadoEn: row.actualizadoEn,
    estado: row.estado,
    zona: row.zona?.nombre ?? NO_ZONE,
    sala: row.sala?.slug,
    turno: turno?.nombre ?? NO_SHIFT,
    tipo: row.tipo,
    ubicacion: row.ubicacion,
    descripcion: row.descripcion,
    transcripcion: row.transcripcion,
    personasAfectadas: row.personasAfectadas,
    equipo: row.equipo,
    severidadIA: row.severidadIA,
    severidadFinal: row.severidadFinal,
    severidadVigente: vigente,
    coincideIA:
      row.severidadFinal && row.severidadIA ? row.severidadFinal === row.severidadIA : null,
    confianza: row.confianza,
    fuenteTriage: row.fuenteTriage,
    provisional: row.provisional,
    clasificadoPorReglas: classifiedByRules(row),
    emergencia: row.emergencia,
    anonimo: row.anonimo,
    autorId: verAutor ? row.autor.id : null,
    autorCodigo: verAutor ? row.autor.codigo : null,
    autorNombre: verAutor ? row.autor.nombre : null,
    protocolo: row.protocolo?.codigo,
    fotoUrl: row.fotoUrl,
    tiempoAcuseS: ackSeconds(row),
    tiempoCierreMin: closeMinutes(row),
    numEventos: row.eventos.length,
    eventos: eventSummary(row),
    numAcciones: row.acciones.length,
    acciones: actionSummary(row),
  };
  return CSV_COLUMNS.map((c) => values[c]);
}

/** CSV completo (con BOM) de los reportes cargados. */
export function buildReportsCsv(reports: readonly LoadedReport[], viewerRole: Role): string {
  const lines = [csvLine(CSV_COLUMNS), ...reports.map((r) => csvLine(reportCells(r, viewerRole)))];
  return CSV_BOM + lines.join(EOL) + EOL;
}

/** Nombre del archivo descargado, por ejemplo `safemine-reportes_2026-11-01_2026-11-30.csv`. */
export function csvFileName(period: Pick<Period, 'desde' | 'hasta'>): string {
  return `safemine-reportes_${period.desde}_${period.hasta}.csv`;
}
