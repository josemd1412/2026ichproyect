/**
 * Placeholder de B1: B5 reemplaza este archivo por el router, los layouts y la PWA.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { APP_NAME } from '@safemine/shared';

const container = document.getElementById('root');

if (container) {
  createRoot(container).render(
    <StrictMode>
      <main>
        <h1>{APP_NAME}</h1>
      </main>
    </StrictMode>,
  );
}
