# EV4 – Accesibilidad en las 4 condiciones priorizadas

**Fecha:** 07/12/2026 · **Estado:** parte automática y experta hecha; falta la prueba con personas.

## Método

- App local (`npm start`, `LLM_PROVIDER=mock`, datos simulados) en **Google Chrome**, dentro de un marco de **360×780 px** (tamaño de celular).
- Medición con JavaScript de tamaños y separación de controles, desbordes y tamaño de letra.
- Simulaciones por filtro CSS: deuteranopía (matriz de color) y baja visión (desenfoque de 2 px y contraste al 70 %). Texto al 200 % y tema "sol".
- Voz simulada (no hay audio real).
- Umbrales: informe PC2 §2.3 y RNF-01 (objetivos ≥ 20 mm ≈ 76 px, separación ≥ 8 mm ≈ 32 px).
- Severidad: *S* = 0.4·I + 0.3·F + 0.2·R + 0.1·C (escala 1–5).

## Lo que cumple

| Condición | Observado |
| :--- | :--- |
| Daltonismo | En el semáforo de precaución con filtro de deuteranopía, la forma (triángulo) y el texto "PRECAUCIÓN" siguen identificando el estado. |
| Baja visión | Con desenfoque y contraste reducido, el semáforo de precaución se reconoce por forma, tamaño y título. |
| Hipoacusia (sin audio) | El resumen, el protocolo, la confirmación de envío y las instrucciones de emergencia aparecen como texto. |
| Guantes | Los botones de acción principales miden ≥ 76 px de alto. La emergencia por voz y la alerta del supervisor funcionan; en la alerta, "Recibido" queda visible y con el foco dentro del diálogo. |

## Hallazgos

| ID | Hallazgo | Evidencia | I | F | R | C | S | Propuesta |
| :--- | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| EV4-01 | En el semáforo (P04) los botones **Enviar, Corregir y Cancelar quedan fuera de la pantalla**; hay que desplazarse. | "Enviar" empieza en y = 933 px en una pantalla de 780 px (página de 1333 px). | 4 | 5 | 4 | 5 | **4.4** | Fijar las acciones en la parte inferior y compactar la forma y el protocolo. |
| EV4-02 | La separación entre "Toca para hablar" y los botones Ayuda y Emergencia es de **12 px** (se pide ≥ 32 px). También hay 16–24 px entre otros controles (tarjetas del supervisor, severidad en S03, P04, P09). | Medición en P02, S01, S03. | 3 | 5 | 4 | 4 | **3.9** | Usar la variable `--touch-gap` en esas pantallas. |
| EV4-03 | Con **texto al 200 %**, la cabecera se rompe, aparece desplazamiento horizontal y los botones principales quedan fuera de la vista (WCAG 1.4.4 y 1.4.10). | P02: 216 px de desborde horizontal. | 4 | 2 | 4 | 4 | **3.4** | Cabecera que se ajuste en varias líneas y alturas relativas en el botón principal. |
| EV4-04 | Etiquetas de **12 px** (Zona, Turno y otras). | Medición en todas las pantallas. | 2 | 5 | 2 | 4 | **3.1** | Mínimo 16 px. |
| EV4-05 | El botón **Perfil mide 68×48 px** y "Volver" en P09 mide 75×48 px. | El tamaño de Perfil se redujo a propósito en el commit `805b10b`. | 2 | 5 | 1 | 5 | **3.0** | El equipo decide si lo acepta (acción secundaria) o lo devuelve a ≥ 76 px. |

## Sin probar (pendiente del equipo)

- Personas reales con guantes, lentes empañados, sol directo, hipoacusia o daltonismo.
- Un celular físico y un lector de pantalla.
- Semáforos verde y rojo con los filtros, P03 y P04b.
- La navegación por teclado del escritorio no se repitió aquí (la cubren las pruebas automáticas de FE8).
