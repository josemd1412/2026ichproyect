import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import type { ServerOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const frontendDir = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(frontendDir, '..');

/**
 * HTTPS local opcional (el micrófono en el celular exige HTTPS).
 *
 * Orden de búsqueda:
 * 1. Variables `HTTPS_CERT_FILE` y `HTTPS_KEY_FILE` (rutas absolutas o relativas a la raíz).
 * 2. `certs/localhost.pem` y `certs/localhost-key.pem` en la raíz del repositorio
 *    (o en `frontend/certs/`).
 * Si no hay certificados, Vite arranca en HTTP. Ver `frontend/README.md` para generarlos con mkcert.
 */
function loadHttpsOptions(env: Record<string, string>): ServerOptions['https'] {
  const candidates: Array<[string, string]> = [];
  if (env.HTTPS_CERT_FILE && env.HTTPS_KEY_FILE) {
    candidates.push([
      resolve(repoRoot, env.HTTPS_CERT_FILE),
      resolve(repoRoot, env.HTTPS_KEY_FILE),
    ]);
  }
  for (const dir of [resolve(repoRoot, 'certs'), resolve(frontendDir, 'certs')]) {
    candidates.push([resolve(dir, 'localhost.pem'), resolve(dir, 'localhost-key.pem')]);
  }
  const found = candidates.find(([cert, key]) => existsSync(cert) && existsSync(key));
  if (!found) return undefined;
  const [cert, key] = found;
  return { cert: readFileSync(cert), key: readFileSync(key) };
}

/** Chunks de librerías (nombre y módulos que captura). */
const VENDOR_CHUNKS: Array<[string, RegExp]> = [
  ['react', /node_modules[\\/](react|react-dom|scheduler)[\\/]/],
  ['router', /node_modules[\\/](react-router|react-router-dom|cookie|set-cookie-parser)[\\/]/],
  ['zod', /node_modules[\\/]zod[\\/]/],
  [
    'socket',
    /node_modules[\\/](socket\.io-client|socket\.io-parser|engine\.io-client|engine\.io-parser|@socket\.io[\\/]component-emitter|xmlhttprequest-ssl)[\\/]/,
  ],
];

export default defineConfig(({ mode }) => {
  // Lee el .env de la raíz (mismo archivo que el backend); solo se usa en la configuración.
  const env = { ...loadEnv(mode, repoRoot, ''), ...process.env } as Record<string, string>;
  const backendUrl = env.BACKEND_URL ?? `http://localhost:${env.PORT ?? '3000'}`;
  const https = loadHttpsOptions(env);

  const proxy = {
    '/api': { target: backendUrl, changeOrigin: true },
    '/socket.io': { target: backendUrl, changeOrigin: true, ws: true },
  };

  return {
    envDir: repoRoot,
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        // `script-defer`: registerSW.js no bloquea el primer pintado (EVF.5, hallazgo EVF-05).
        injectRegister: 'script-defer',
        includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: 'SafeMine Hands-Free',
          short_name: 'SafeMine',
          description:
            'Reporta riesgos de seguridad en minería y construcción hablando, sin quitarte los guantes.',
          lang: 'es',
          dir: 'ltr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#4EB693',
          theme_color: '#215F59',
          categories: ['productivity', 'utilities'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          ],
        },
        workbox: {
          // Caché del app shell: la PWA abre sin red (HU-10, criterio 1). Se precachean todos los
          // chunks (librerías, operario y también los diferidos de H01 y la vista 💻 del supervisor,
          // que suman unos 40 KB), así ninguna pantalla depende de la red. Cualquier ruta
          // (/operario, /operario/semaforo…) cae en index.html. La API nunca se cachea: sin red la reemplaza la cola offline (FE6).
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          // Background Sync de la cola offline (FE6): avisa a la app al volver la señal.
          importScripts: ['sw-sync.js'],
        },
        devOptions: { enabled: false },
      }),
    ],
    build: {
      rolldownOptions: {
        output: {
          // Code splitting (EVF.5): las librerías van en chunks propios, que el navegador guarda en
          // caché entre despliegues porque casi nunca cambian. H01 y la vista 💻 del supervisor se
          // separan solas porque sus rutas usan `React.lazy`.
          codeSplitting: {
            groups: VENDOR_CHUNKS.map(([name, test]) => ({ name, test, priority: 10 })),
          },
        },
      },
    },
    server: {
      host: true, // accesible desde el celular en la misma red
      port: 5173,
      https,
      proxy,
    },
    preview: {
      host: true,
      port: 4173,
      https,
      proxy,
    },
  };
});
