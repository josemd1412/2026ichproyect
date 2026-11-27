import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Configuración mínima de B1. B5 agrega vite-plugin-pwa, HTTPS (mkcert) y el proxy al backend.
export default defineConfig({
  plugins: [react()],
});
