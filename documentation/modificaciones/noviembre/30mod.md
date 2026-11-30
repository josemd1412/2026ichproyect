# Modificaciones – 30/11/2026

## Prompt 1 – Mejorar el diseño de las pantallas para Android
Revisión visual de la PWA en Chromium con emulación de un Android de 360×740 (datos del *seed*, `LLM_PROVIDER=mock`) y la guía `mobile-design`. No cambian requisitos, flujos ni objetivos táctiles (76 px, separación de 32 px, botón de hablar ≥ 50 %).

| Pantalla | Problema | Cambio |
| :--- | :--- | :--- |
| P02 | Medía 848 px: "Emergencia" quedaba cortada bajo el borde y su texto se salía del botón | Mide 740 px y cabe sin desplazar: cabecera de una línea, menos espacio vertical y texto auxiliar más pequeño |
| P01 | Desborde horizontal (380 px); "Borrar" e "Ingresar" se salían de la tecla | Texto de las teclas ajustado; sin desborde |
| P00, P01 | La cabecera mostraba "Sin asignar / Sin iniciar" antes del turno | Zona y turno se ocultan si no hay sesión |
| S01 📱 | Desborde horizontal (401 px) por los contadores; tarjetas con el texto en una columna angosta | Contadores de ancho flexible; severidad en franja superior y texto a lo ancho |
| S03 📱 | La forma de severidad comprimía el título en tres líneas | Severidad arriba, título y estado debajo |
| Todas | "Deslizar para recargar" de Android activo; poca respuesta al tocar | `overscroll-behavior-y: none` y estado presionado en los botones |

- Archivos: `design-system/{tokens,components}.css`, `layouts/{MobileShell.tsx,layouts.css}`, `features/operario/{operario,report}.css`, `features/supervisor/supervisor.css`. Los cambios de tarjetas y S03 solo aplican al *shell* celular.
- Verificación: `build`, `lint` y `prettier --check` en verde; 666 tests pasan y 2 se omiten. Sin desborde horizontal en las pantallas capturadas.
- No verificado: celular Android físico (TalkBack, guantes, fuente al 200 %), temas claro y sol directo, interfaz desktop en captura; P04 (semáforo) y P05 no se capturaron.
- Pendientes propuestos: botón de hablar fijo al pie en P04b, P06 y P08; en S01, plegar las alertas cerradas; agrupar P09 y acortar P00; gesto "Atrás" de Android en P04 y S02.
