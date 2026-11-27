import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design-system/tokens.css';
import { App } from './app/App';

// El service worker lo registra vite-plugin-pwa (injectRegister: 'auto', registerType: 'autoUpdate').
const container = document.getElementById('root');

if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
