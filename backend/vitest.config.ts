import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'backend',
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts', 'test/**/*.{test,spec}.ts'],
    // PostgreSQL desechable (o el de TEST_DATABASE_URL) compartido por todos los archivos.
    globalSetup: ['test/global-setup.ts'],
  },
});
