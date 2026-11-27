import { defineConfig } from 'vitest/config';

// Un proyecto de Vitest por workspace; cada uno define su entorno en su propio vitest.config.ts.
export default defineConfig({
  test: {
    projects: ['shared', 'backend', 'frontend'],
    passWithNoTests: true,
  },
});
