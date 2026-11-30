# @safemine/frontend

PWA _mobile-first_ de SafeMine Hands-Free (React + Vite + `vite-plugin-pwa`). Base creada en el nodo B5 del [grafo de tareas](../documentation/grafo.md).

## Estructura

```
src/
├── main.tsx            # punto de entrada (tokens.css + <App />)
├── app/                # App (proveedores), router por rol y plataforma, registro de rutas, páginas genéricas
├── layouts/            # MobileShell 📱 (prioritaria), DesktopShell 💻, estado de red
├── design-system/      # tokens.css, temas, ThemeProvider, Button, StatusShape, contraste WCAG
└── features/<feature>/ # pantallas de cada feature (operario, supervisor, hse); llegan en los nodos FE*
```

## Cómo registra una feature sus rutas

No hay un archivo central de rutas. Cada feature crea `src/features/<feature>/routes.tsx` y el router lo descubre con `import.meta.glob`:

```tsx
// src/features/operario/routes.tsx
import type { FeatureRoute } from '../../app/featureRoutes';
import { MainScreen } from './P02MainScreen';
import { TrafficLightScreen } from './P04TrafficLight';

export const routes: FeatureRoute[] = [
  {
    path: '/operario',
    title: 'Mantén para hablar',
    element: <MainScreen />,
    roles: ['operario'],
    platforms: ['mobile'],
  },
  {
    path: '/operario/semaforo',
    element: <TrafficLightScreen />,
    roles: ['operario'],
    fullScreen: true,
  },
];
```

- `roles` y `platforms` son opcionales (si faltan, la ruta vale para todos). Si el rol o la interfaz no coinciden, se muestra un mensaje amable en vez de la pantalla.
- `title` hace que la ruta aparezca en la navegación del `DesktopShell` y en el inicio temporal.
- `fullScreen` oculta la cabecera del `MobileShell` (semáforo P04, emergencia P06).
- Dos features no pueden registrar la misma ruta: el arranque falla con un mensaje claro.

## Shells

`AppShell` elige el shell con `selectPlatform(rol, ancho)`:

| Rol             | Ancho      | Shell          |
| :-------------- | :--------- | :------------- |
| Operario        | cualquiera | `MobileShell`  |
| Supervisor, HSE | < 1280 px  | `MobileShell`  |
| Supervisor, HSE | ≥ 1280 px  | `DesktopShell` |

El rol, la zona y el turno vienen de `useSession()` (`src/app/session.tsx`), que lee el _store_ de sesión real (FE2). Sin sesión, el rol vale `operario`.

## Sesión, API y rutas de FE2

- **Cliente HTTP** (`src/core/api`): `api.call(nombre, { body, params, query })` usa método, ruta y esquemas de `apiContract`, valida la respuesta con Zod, agrega `Authorization: Bearer` y convierte cualquier `ApiError` en `ApiRequestError { status, code, mensaje, detalles }` con un `mensaje` amable (`detailNumber('intentosRestantes')`, `detailFlag('ofrecerQr')`). Un 401 con token cierra la sesión como vencida. `createApiClient({ fetch, getToken, onUnauthorized })` permite clientes propios.
- **_Store_ de sesión** (`src/core/store`, Zustand persistido en `localStorage` con la clave `safemine.session`): `token`, `expiraEn`, `user`, `profile`, `sala`, `consentAccepted`, `pendingConsents`, `lastUserCode`, `endedReason`. Acciones: `loginWithPin`, `loginWithQr`, `savePreferences(patch)` (aplica al instante y envía el `PATCH`), `acceptConsents`, `logout`; utilidades `getAuthToken`, `isSessionActive`, `toAppRole` (brigada → interfaz de supervisor, admin → HSE) y `getSessionTelemetry()` (telemetría con el token del _store_).
- **`SessionProvider`** aplica el tema y la voz del perfil (HU-24) cada vez que cambia y cierra la sesión cuando vence el token. **`<RequireSession>`** protege una pantalla: sin sesión lleva a P01 (o a P00 en el primer uso). Las features lo usan alrededor de sus pantallas.
- **Raíz `/`**: primer uso → `/bienvenida` (P00); sin sesión → `/ingreso` (P01); con sesión → el inicio del rol (`/operario`, `/supervisor`, `/hse`) si su feature ya lo registró, o un inicio temporal.
- **Rutas de `features/operario`** (FE2): `/bienvenida` (P00), `/ingreso` (P01), `/perfil` (P09). `components/MicIndicator.tsx` es el indicador de micrófono activo reutilizable.

## Tiempo real y supervisor en el celular (FE4)

- **Cliente de tiempo real** (`src/core/realtime`): Socket.IO tipado con los eventos de `@safemine/shared`. `useRealtime()` conecta con el token del _store_ (`auth: { token }`), envía `room:join` con la zona y el turno de la sesión y devuelve `{ status, channel, presence, error, reconnections, live }`. `useRealtimeEvent('report:new', handler)` se suscribe a un evento (payload ya validado con Zod) y `useRealtimeReconnect(handler)` se llama tras cada reconexión, ya unido otra vez a la sala (para recargar datos). La conexión es compartida y se cierra cuando ninguna pantalla la usa. En tests: `installFakeRealtime()` de `core/realtime/testing` da un socket falso con `serverEmit`, `dropConnection`, `serverConnect`, `reconnect` y `joins()`.
- **Feature `supervisor`** (roles de interfaz `supervisor`, que incluye a la brigada, y `hse`):
  - `/supervisor` – **S01 compacto**: sala, "N operarios conectados", estado "En vivo", contadores por severidad y estado, y tarjetas de alerta en el orden del servidor (rojo → ámbar → verde, luego la más antigua). Se actualiza con `report:new`, `report:updated` y `report:voided`.
  - **S02** (en todas las pantallas del supervisor): rojo o emergencia → _overlay_ a pantalla completa, bloqueante (resto inerte), con vibración larga y alarma que se repiten cada 5 s; solo se cierra con "Recibido" (`POST /reports/:id/ack`) y abre S03. Ámbar o verde → aviso superior no bloqueante con sonido suave. `help:request` → aviso "{operario} pide ayuda".
  - `/supervisor/reporte/:id` – **S03**: datos, transcripción, "Sugerido por IA", severidad IA frente a final, protocolo citado y acciones Recibido, Asignar (opciones rápidas por toque o dictado), Cerrar (nota opcional), Anular (falsa alarma o duplicado) y cambio de severidad, que se envía como `severidadFinal` con la siguiente acción.
  - Ganchos: `SupervisorScreen` (sesión + tiempo real + S02) y `useSupervisorStore` para la vista desktop (FE8); `RecognizeSlot.tsx` es el hueco del botón "Reconocer" (FE7).

## Supervisor en desktop (FE8)

- **Elección de vista:** las rutas `/supervisor` y `/supervisor/reporte/:id` envuelven su pantalla en `SupervisorPlatformView` (`features/supervisor/desktop/`). Con `usePlatform() === 'desktop'` (supervisor u HSE con ventana ≥ 1280 px) se ve `SupervisorDesktop`; en pantallas menores, la vista compacta de FE4 (S01 y S03 a pantalla completa).
- **S01 completo 💻** en tres zonas:
  1. Filtros por zona, estado, tipo y severidad en la _query_ (`?zona=z3&estado=ENVIADO&tipo=gas&severidad=rojo`), que se aplican sobre los reportes ya cargados, sin volver a pedirlos, y se pueden compartir como enlace. Debajo, "Mostrando N de M", contadores por severidad (abiertas) y estado, operarios conectados con su nombre y la lista de atajos.
  2. Alertas agrupadas por zona (nombres de `GET /api/zones`), con rojo arriba y grupos ordenados por su alerta más grave. Una alerta nueva (`report:new`) aparece en su grupo con una animación breve (se anula con `prefers-reduced-motion`) y se anuncia en una región `aria-live` ("Nueva alerta precaución: Derrumbe en Zona 4").
  3. Panel de detalle S03 integrado (`ReportDetail embedded`): `/supervisor/reporte/:id` conserva los filtros, y "Recibido" en S02 abre el reporte en este panel.
- **Teclado (HU-17 c. 3, WCAG 2.2 AA):** ↑/↓, Inicio/Fin recorren la lista (un solo elemento tabulable); Enter abre el detalle y lleva el foco a su título; **R** = Recibido, **A** = Asignar (abre el formulario y enfoca "Responsable"), **C** = Cerrar (abre el formulario de cierre); Esc cierra el detalle y devuelve el foco a la tarjeta. Los atajos no actúan dentro de campos de texto y se declaran con `aria-keyshortcuts`. Mientras S02 está abierto, `useBlockingFocusTrap` atrapa el foco en el diálogo; Esc no lo cierra (solo "Recibido").
- **Reutilización:** `useSupervisorStore`, `actions.ts` (vía `ReportDetail`), `AlertCard` (nuevas _props_ `to`, `zoneName` y atributos del enlace) y `S03ReportDetail` (`ReportDetail` con `embedded` y un `ref` con `run('ack' | 'assign' | 'close')`).
- **Para FE9 (H01):** `SupervisorPlatformView` muestra cómo elegir la vista con `usePlatform()`; `desktop/filters.ts` (filtros en la URL, agrupar y contar) y `useBlockingFocusTrap` son reutilizables.

## Design system

- **Tokens** (`design-system/tokens.css`): tipografía condensada gruesa, `--font-size-status` (44 px ≥ 32 pt), espaciado `--space-*`, `--touch-min` (76 px ≈ 20 mm) y `--touch-gap` (32 px ≈ 8 mm).
- **Temas** (`design-system/themes.ts`, fuente única de colores): `oscuro` (por defecto), `claro` y `sol` (sol directo: solo blanco y negro, sin grises). El `ThemeProvider` aplica `data-theme` y las variables `--color-*` en `<html>`. Los ids coinciden con el enum de temas de `@safemine/shared`.
- **Semáforo** seguro para deuteranopía: `--color-controlado` (verde azulado, texto negro), `--color-precaucion` (ámbar, texto negro), `--color-peligro` (rojo oscuro, texto blanco). `themes.test.tsx` verifica que todos los pares texto/fondo tengan contraste ≥ 7:1.
- **Componentes:** `Button` (táctil grande; variantes `primary`, `secondary`, `danger`) y `StatusShape` (círculo ✓ CONTROLADO, triángulo ! PRECAUCIÓN, octágono ✕ PELIGRO, con texto y `aria-label`).

## Desarrollo

```bash
npm run dev -w @safemine/frontend   # Vite en :5173; /api y /socket.io van al backend en :3000
```

El _proxy_ usa `BACKEND_URL` si está definida, o `http://localhost:$PORT` (por defecto 3000), leyendo el `.env` de la raíz.

### HTTPS local (necesario para el micrófono en el celular)

Los navegadores del celular solo permiten el micrófono en HTTPS. Si existen certificados, Vite arranca en HTTPS; si no, en HTTP.

1. Instala [mkcert](https://github.com/FiloSottile/mkcert) y su CA local: `mkcert -install`.
2. Desde la raíz del repositorio genera el certificado para tu IP de la red local (cámbiala por la tuya):

   ```bash
   mkdir -p certs
   mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 192.168.1.50
   ```

3. Ejecuta `npm run dev` y abre `https://192.168.1.50:5173` en el celular.
4. En el celular, instala la CA de mkcert (archivo `rootCA.pem` de `mkcert -CAROOT`) para que el navegador confíe en el certificado.

También se pueden indicar rutas propias con `HTTPS_CERT_FILE` y `HTTPS_KEY_FILE` (relativas a la raíz). La carpeta `certs/` está en `.gitignore`.

## PWA

`npm run build` genera `dist/manifest.webmanifest` (nombre "SafeMine Hands-Free", `standalone`, `portrait`) y `dist/sw.js` (Workbox, `registerType: 'autoUpdate'`, caché del _app shell_). La cola offline de reportes la agrega FE6.

## Rendimiento de carga (EVF.5)

- **Chunks de librerías** (`build.rolldownOptions.output.codeSplitting` en `vite.config.ts`): `react`, `router`, `zod` y `socket` van aparte del código de la app, así el navegador los conserva entre despliegues.
- **Pantallas diferidas:** H01 (`features/hse/routes.tsx`) y la vista 💻 del supervisor (`SupervisorPlatformView`) se importan con `React.lazy`, así que el celular no las descarga. `app/LazyBoundary.tsx` da el `Suspense` con un aviso accesible (`role="status"`, `aria-busy`); el router envuelve además cada ruta en un `LazyBoundary`, por lo que una feature puede registrar un elemento `lazy` sin poner el suyo.
- **Offline:** el _precache_ de Workbox sigue incluyendo todos los `.js` y `.css`, también los diferidos (unos 40 KB), así que ninguna pantalla necesita red para abrir.
- `registerSW.js` se carga con `defer` (`injectRegister: 'script-defer'`) y no bloquea el primer pintado.
- La compresión brotli/gzip la hace el backend con `@fastify/compress` (ver `backend/src/app.ts`).
