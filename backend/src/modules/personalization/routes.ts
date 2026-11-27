/**
 * Entrada del cargador de módulos para la personalización continua (BE9). El código vive en
 * `profile/personalization/`; el cargador solo lee `src/modules/<modulo>/routes.ts`.
 *
 * El nombre de la carpeta importa: `personalization` se carga antes que `reports` (orden
 * alfabético), y así el hook que mide las palabras por minuto alcanza a `POST /api/reports/draft`.
 */
export { default } from '../profile/personalization/routes';
