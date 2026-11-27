/*
 * Background Sync de la cola offline (FE6, CU-13). Lo importa el service worker que genera
 * vite-plugin-pwa (`workbox.importScripts`). Al recuperar la señal, el navegador dispara `sync`
 * con la etiqueta `safemine-cola`; el service worker avisa a las pestañas abiertas y la app envía
 * la cola con el token de la sesión (que vive en la página, no en el service worker).
 */
self.addEventListener('sync', (event) => {
  if (event.tag !== 'safemine-cola') return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) client.postMessage({ type: 'safemine:sync' });
    }),
  );
});
