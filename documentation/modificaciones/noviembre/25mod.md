# Modificaciones – 25/11/2026

## Prompt 1 – Documentos base de la PC2
- Se creó `requerimentos/informe-avance-pc2.md` con stakeholders, PACT, RF/RNF, matriz de trazabilidad, sistemas similares, criterios de usabilidad, 3 alternativas, diseño de fidelidad media y Gantt.
- Se agregaron a `propuesta.md` 25 historias de usuario y 13 casos de uso.
- Se creó `desing/arquitectura.md` (monolito modular, C4 L1–L3).

## Prompt 2 – Usuarios con discapacidad
- Informe §2.3: se redujo a 4 condiciones (hipoacusia por ruido, guantes / destreza reducida, baja visión y daltonismo). El resto quedó como cobertura secundaria.
- Informe §9.1: se ajustó la referencia a la mudez.

## Prompt 3 – Coherencia tras el cambio de §2.3
- Informe: RNF-01 (separación de 8 mm, sin gestos finos), RNF-03 (3 temas), filas de la matriz, criterio de accesibilidad de §8.1, patrones de vibración en §8.3 y el Flujo 1, y salida en PACT.
- `propuesta.md`: HU-02 y HU-06 (patrones de vibración y resumen en texto).
- `arquitectura.md`: temas y patrones de vibración en los componentes del frontend.

## Prompt 4 – CLAUDE.md
- Se creó `CLAUDE.md` en la raíz con el mapa de documentos, las reglas de coherencia entre documentos y la validación de los diagramas Mermaid.

## Prompt 5 – Stakeholders reducidos a 6
- Informe §2.1: se pasó de 10 a 6 stakeholders.
  - Primarios: operario y supervisor.
  - Secundarios: ingeniero HSE y brigada.
  - Terciarios: gerencia (absorbe la fiscalización de SUNAFIL y OSINERGMIN) y comité de SST (absorbe a las contratistas).
  - Se agregó una nota explicando la agrupación y que el administrador de TI es un rol técnico, no un stakeholder. Cada stakeholder ahora indica los RF/RNF en los que influye.
- `propuesta.md`: en la tabla de actores, el Administrador pasó de "Secundario" a "Rol técnico de soporte (no stakeholder)".
- `CLAUDE.md`: se agregó la regla de coherencia de los stakeholders.
- Se verificó que no cambian el C4 de `arquitectura.md` (solo modela operario, supervisor, HSE y brigada), las personas, PACT ni la matriz.

## Prompt 6 – Casos de uso en `requerimentos/`
- Se movieron los casos de uso de `propuesta.md` a `requerimentos/casos-de-uso.md`: actores, diagrama y CU-01 a CU-13, con enlaces a RF, HU y pantallas.
- En `propuesta.md` quedó solo un enlace al nuevo archivo, para no duplicar el contenido. El título de la sección pasó a "Historias de usuario".
- Se actualizaron los enlaces en `requerimentos/informe-avance-pc2.md` y `desing/arquitectura.md`, y las rutas de CU en `CLAUDE.md`.

## Prompt 7 – Remapeo de rutas tras mover archivos a `entregables/`
- El usuario movió `labpc2.md` e `informe-avance-pc2.md` a `entregables/`. No se movió ningún archivo, solo se corrigieron las rutas:
  - `entregables/informe-avance-pc2.md`: enlace a `../requerimentos/casos-de-uso.md`.
  - `requerimentos/casos-de-uso.md`: 2 enlaces a `../entregables/informe-avance-pc2.md`.
  - `propuesta.md`: enlace a `entregables/informe-avance-pc2.md`.
  - `desing/arquitectura.md`: enlace a `../entregables/informe-avance-pc2.md`.
  - `CLAUDE.md`: rutas de `labpc2.md` y del informe.
- Se verificó con un script que todos los enlaces `.md` entre documentos resuelven a archivos existentes.
- Las rutas de las entradas anteriores de este registro no se cambiaron: describen el estado en su momento.

## Prompt 8 – Botón "Agradecer" → "Reconocer" (CU-08)
- Se renombró la acción del supervisor de "Agradecer" a "Reconocer", para que quede claro que el botón sirve para reconocer al operario.
- `requerimentos/casos-de-uso.md` (CU-08): nueva fila "Propósito" y flujo con "presiona el botón Reconocer".
- `propuesta.md` (HU-18): historia y criterios de aceptación con "reconocer" y "reconocimientos".
- `entregables/informe-avance-pc2.md`: RF-18, pantalla S03, diagrama de pantallas y paso 11 del Flujo 1.
- `desing/arquitectura.md`: componente `recognition`, endpoint `/reports/:id/thanks` → `/reports/:id/recognize` y evento `recognition:new`.
- Se mantuvo el "Gracias, Rubén" que dice el asistente al enviar un reporte: es otra interacción.

## Prompt 9 – Librerías del backend y sin Docker
- `desing/arquitectura.md`:
  - Se amplió D4 con las alternativas evaluadas (Express, NestJS, Hono).
  - Nueva sección §1.1 con las librerías del backend: Fastify + `fastify-type-provider-zod`, plugins `@fastify/*`, Socket.IO, Zod, Prisma, SDKs de LLM, `tsx` y Vitest.
  - Nueva decisión D10 "Sin Docker" (proyecto académico).
  - Se quitó `docker-compose.yml` de la estructura del repositorio.
- El término "Contenedores" del C4 nivel 2 se mantuvo: es terminología de C4, no de Docker.
