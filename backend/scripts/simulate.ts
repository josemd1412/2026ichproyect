/**
 * `npm run simulate`: reportes simulados en vivo hacia una sala (BE12; HU-22 criterio 2).
 *
 * Uso (desde la raíz o desde backend/, con el servidor corriendo: `npm run dev`):
 *
 *   npm run simulate
 *   npm run simulate -- --sala zona-3-dia --intervalo 10 --cantidad 5 --supervisor
 *
 * Opciones:
 *   --url <url>          Backend (por defecto http://localhost:3000)
 *   --sala <slug>        Sala destino (por defecto zona-1-dia)
 *   --intervalo <seg>    Segundos entre reportes (por defecto 20)
 *   --cantidad <n>       Reportes a enviar (por defecto, sin límite hasta Ctrl+C)
 *   --sin-emergencias    No envía emergencias
 *   --supervisor         También hace de supervisor: escucha la sala y da el acuse
 *   --semilla <n>        Semilla de las frases (por defecto 22)
 *   --ayuda              Muestra esta ayuda
 */
import { parseArgs } from 'node:util';
import { runSimulation, SimulatorError } from './simulator';

const AYUDA = `Simulador de SafeMine Hands-Free: envía reportes realistas a una sala por la API real.

  npm run simulate -- [opciones]

  --url <url>          Backend (por defecto http://localhost:3000)
  --sala <slug>        Sala destino, por ejemplo zona-1-dia (por defecto)
  --intervalo <seg>    Segundos entre reportes (por defecto 20)
  --cantidad <n>       Reportes a enviar (por defecto, sin límite hasta Ctrl+C)
  --sin-emergencias    No envía emergencias
  --supervisor         También hace de supervisor: escucha la sala y da el acuse
  --semilla <n>        Semilla de las frases (por defecto 22)
  --ayuda              Muestra esta ayuda`;

function positive(name: string, value: string | undefined, fallback: number | null): number | null {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    console.error(`La opción --${name} debe ser un número mayor que 0 (recibí "${value}").`);
    process.exit(1);
  }
  return n;
}

async function main(): Promise<void> {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        url: { type: 'string', default: 'http://localhost:3000' },
        sala: { type: 'string', default: 'zona-1-dia' },
        intervalo: { type: 'string' },
        cantidad: { type: 'string' },
        'sin-emergencias': { type: 'boolean', default: false },
        supervisor: { type: 'boolean', default: false },
        semilla: { type: 'string' },
        ayuda: { type: 'boolean', short: 'h', default: false },
      },
      allowPositionals: false,
    }));
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${AYUDA}`);
    process.exit(1);
  }
  if (values.ayuda) {
    console.log(AYUDA);
    return;
  }

  const controller = new AbortController();
  process.once('SIGINT', () => {
    console.log('\nCtrl+C: terminando la simulación…');
    controller.abort();
  });

  try {
    await runSimulation({
      url: values.url,
      sala: values.sala.replace(/^room:/, ''),
      intervaloSeg: positive('intervalo', values.intervalo, 20)!,
      cantidad: positive('cantidad', values.cantidad, null),
      emergencias: !values['sin-emergencias'],
      supervisor: values.supervisor,
      semilla: positive('semilla', values.semilla, 22)!,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof SimulatorError) {
      console.error(`No se pudo simular: ${error.message}`);
      process.exit(1);
    }
    throw error;
  }
}

await main();
