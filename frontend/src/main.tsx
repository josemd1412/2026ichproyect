import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design-system/tokens.css';
import { App } from './app/App';
import { reloadOnNewVersion } from './app/appUpdate';
import { startOfflineSync } from './core/offline';

// El service worker lo registra vite-plugin-pwa (injectRegister: 'auto', registerType: 'autoUpdate').
// Cola offline (FE6): lee IndexedDB y envía lo pendiente al volver la señal.
startOfflineSync();
reloadOnNewVersion();

const container = document.getElementById('root');

if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
