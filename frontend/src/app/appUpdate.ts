/**
 * La PWA guarda una copia para funcionar sin señal; tras un despliegue seguía mostrando la anterior
 * hasta cerrarla dos veces. Cuando llega una versión nueva se recarga: enseguida si se acaba de
 * abrir y, si ya se está usando, la próxima vez que pase a segundo plano (no corta un reporte).
 */
const JUST_OPENED_MS = 8000;

export function reloadOnNewVersion(
  container: ServiceWorkerContainer | undefined = navigator.serviceWorker,
  reload: () => void = () => window.location.reload(),
  now: () => number = () => performance.now(),
): void {
  // Sin controlador previo es la primera instalación: no hay versión vieja que reemplazar.
  if (!container?.controller) return;
  const openedAt = now();
  let done = false;
  const apply = () => {
    if (done) return;
    done = true;
    reload();
  };
  container.addEventListener('controllerchange', () => {
    if (now() - openedAt < JUST_OPENED_MS || document.visibilityState === 'hidden') return apply();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') apply();
    });
  });
  // Al volver a la app instalada se busca si hay una versión nueva.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    void container.getRegistration().then((r) => r?.update().catch(() => undefined));
  });
}
