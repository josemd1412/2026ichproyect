# Modificaciones – 07/12/2026

## Prompt – Últimas oleadas (E1 a E6)
- Decisiones del usuario: PostgreSQL también en local; en E1 solo la parte automática y **esperar** a las pruebas con usuarios (EV3) y a las etiquetas del experto (EV2) antes de EV5; trabajar en `dev` sin *push*.
- **PostgreSQL local:** `npm run db:setup | db:up | db:down | db:status`; las pruebas levantan un PostgreSQL desechable; quitado el adaptador SQLite; actualizada la decisión D5. El fallo de `npm start` anotado el 02/12 ya no se reproduce. `.env` local actualizado. 697 tests en verde.
- G2 (MVP) marcado 🟢. Lanzada la oleada **E1** (EV1, EV2 y la parte automática de EV4).
- **E1 (parte automática):**
  - **EV1 🟢:** latencia, carga de 50 clientes, Lighthouse y modo sin señal (`evaluacion/ev1-pruebas-tecnicas.md`). Graves: la emergencia sin señal se pierde (EV1-01) y el cliente no tiene límite de tiempo (EV1-02).
  - **EV2 🟡:** set de 60 frases, hoja del experto y scripts de precisión y WER; faltan las etiquetas.
  - **EV4 🟡:** probado en Chrome a 360×780; en P04 las acciones quedan fuera de la pantalla (EV4-01).
- El usuario añadió `documentation/evaluacion/` a `.gitignore`; no se fuerzan archivos nuevos de esa carpeta.
- **Pausa:** EV5 espera a EV3 (pruebas con usuarios) y a las etiquetas del experto.
- **Detenido a pedido del usuario**, que va a modificar el frontend y probar el despliegue. Se pararon la corrección de la emergencia (EV1-01 y EV1-02, **sin integrar**) y la clasificación de las 60 frases con Ollama.

## Prompt – Especificaciones y guía de uso
- Nuevos `testing/especificaciones.md` y `testing/guia-de-uso.md`, verificados contra el código y la app local.
- `testing/README.md`: corregidos los comandos que aún usaban SQLite.
- Hallazgo nuevo: la brigada recibe 403 al listar las alertas de una sala (la interfaz de supervisor no carga la lista).

## Prompt – Tema claro por defecto
- La app arranca en **claro**; el modo oscuro y "sol directo" se eligen en Mi perfil.
- Cambiados: `DEFAULT_THEME`, respaldo CSS, `index.html`, manifest de la PWA, esquema Prisma, seed y pruebas. Migración `20261207200000_tema_claro_por_defecto` (pasa a claro los perfiles que tenían oscuro). Aplicada en la base local; en el despliegue falta aplicarla.
- Documentos: informe PC2 (§2.3 y RNF-03), `frontend/README.md` y especificaciones.

## Prompt – Cabecera del celular
- En la interfaz celular, **Perfil y "En línea" van a la izquierda; Zona y Turno, a la derecha** (`layouts/MobileShell.tsx`, `layouts.css`). Además, "Zona 1" y "En línea" ya no se parten en dos líneas.

## Prompt – Íconos del micrófono y menú lateral
- Botón e indicador de micrófono usan `mic.svg` (en reposo) y `mic-fill.svg` (grabando), con `design-system/Icon.tsx` (toman el color del tema).
- El botón "Perfil" de la cabecera del celular pasa a ser el ícono `list.svg`, que abre un menú lateral desde la izquierda con **Inicio**, **Mis reportes** (solo operario) y **Mi perfil** (`layouts/MobileMenu.tsx`).
- "Mi perfil" tiene ahora un botón **Volver**. Prueba nueva `MobileMenu.test.tsx`.

## Prompt – Filtros del supervisor en el celular
- En S01 celular, los cuadros del resumen (Peligro, Precaución, Controlado, Nuevo, Recibido, En atención, Cerrado) quedan reemplazados por **dos filtros que se despliegan en la misma pantalla** (sin ventana emergente): Tipo (Peligro, Precaución, Controlado) y Estado (Nuevo, Recibido, En atención, Cerrado), con sus contadores; se combinan y "Quitar filtros" los limpia.
- S01 celular ya no repite "Zona · turno": esa información está en la cabecera.
- S01 celular, tema claro: fondo verde menta en degradado (#4EB693 → #3FA382) y botones y tarjetas en blanco humo (#F4F7F6).
- Cabecera del celular (tema claro) en #28716A con texto e ícono en blanco, en todas las pantallas.
- En las tarjetas "Controlado" del tablero, solo la franja y el borde van en #88E788.
- Las opciones de cada filtro (Tipo y Estado) se despliegan debajo de su propio botón, con su mismo ancho (media pantalla); los dos pueden estar abiertos a la vez.
- En las tarjetas de alerta, el estado (Nuevo, Recibido, En atención, Cerrado) es solo texto, sin borde ni fondo.

## Prompt – Revisión del estado del proyecto y del frontend
- Solo revisión, sin cambios de código: 709 tests en verde (2 omitidos), lint y build correctos.
- Detectado: cabecera clara (#28716A) con contraste 5,74:1 (RNF-03 pide ≥ 7:1 en las pantallas del operario) y filtros de S01 celular de 48 px de alto (el objetivo táctil es 76 px). Sin corregir.

## Prompt – Fecha en las tarjetas de alerta
- Las tarjetas de S01 (celular y escritorio) muestran **zona · fecha (DD/MM/AAAA) · hora** del reporte (`AlertCard.tsx`, `formatDate` en `labels.ts`).

## Prompt – Paleta verde menta en todas las pantallas
- La paleta de S01 pasa a ser el **tema claro** completo (`design-system/themes.ts`): fondo menta en degradado, tarjetas blanco humo, barra superior verde oscuro (celular y escritorio) y "Controlado" en #88E788. Oscuro y sol directo no cambian.
- Ajustes de contraste (≥ 7:1, RNF-03): cabecera #28716A → #215F59, fin del degradado #3FA382 → #42A886 y texto secundario en negro. Pruebas de contraste ampliadas.
- Color de la barra del navegador y del manifest de la PWA actualizados. Las capturas de los entregables no se regeneraron.

## Prompt – Íconos de interruptor en el perfil
- En "Mi perfil", los botones "Activado/Desactivado" pasan a ser los íconos `toggle2-on.svg` y `toggle2-off.svg` (sin texto; el estado se anuncia con `aria-checked`).
- El ícono activado va en verde (#28716A).

## Prompt – Logo
- Logo `icons/logo-safemine.svg` en bienvenida (P00), inicio de turno (P01) y perfil (P09), con el componente `design-system/Logo.tsx`.
