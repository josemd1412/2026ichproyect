// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dev-dist/**',
      '**/coverage/**',
      'documentation/**',
      'backend/prisma/migrations/**',
      '.claude/**',
    ],
  },
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['backend/**/*.{ts,js}', 'shared/**/*.{ts,js}', 'scripts/**/*.{js,mjs}', '*.{ts,js}'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    // La voz simulada de las capturas se ejecuta dentro del navegador.
    files: ['frontend/**/*.{ts,tsx,js}', 'scripts/capturas/voz-simulada.js'],
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  prettier,
);
