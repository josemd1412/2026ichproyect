import { defineConfig } from 'tsup';

// Empaqueta el backend en dist/ e incluye el código fuente de @safemine/shared,
// que se publica como TypeScript sin compilar. El resto de dependencias queda externo.
export default defineConfig({
  // Cada módulo con rutas es una entrada propia (dist/modules/<nombre>/routes.js) para que el
  // registro automático de B3 lo encuentre; el código común va a chunks compartidos (splitting).
  entry: ['src/server.ts', 'src/modules/*/routes.ts'],
  splitting: true,
  outDir: 'dist',
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  noExternal: ['@safemine/shared'],
});
