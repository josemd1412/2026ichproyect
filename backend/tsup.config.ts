import { defineConfig } from 'tsup';

// Empaqueta el backend en dist/ e incluye el código fuente de @safemine/shared,
// que se publica como TypeScript sin compilar. El resto de dependencias queda externo.
export default defineConfig({
  entry: ['src/server.ts'],
  outDir: 'dist',
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  noExternal: ['@safemine/shared'],
});
