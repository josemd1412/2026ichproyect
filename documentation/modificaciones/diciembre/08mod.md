# Modificaciones – 08/12/2026

## Prompt – Materiales de prueba con usuarios (EV3)
- Nuevos en `MATERIALES/`: los 5 formatos adaptados a SafeMine en `.docx` (guía del moderador, cuestionario demográfico, consentimiento con Ley 29733, guía de notas con SUS y NASA-TLX, y agradecimiento).
- Corregido en `testing/guia-de-uso.md`: sin señal no se puede dictar (Chrome no transcribe); se reporta con las tarjetas de riesgo.
- Actualizadas las referencias en `CLAUDE.md` y `evaluacion/plan-evaluacion.md`.

## Prompt – Cuestionarios ASQ y PSSUQ
- Nuevo `MATERIALES/06_ASQ_PSSUQ_SafeMine.docx` (ASQ para las 6 tareas y PSSUQ de 16 preguntas).
- Guía del moderador, consentimiento y plan de evaluación: se incluyen ambos y la sesión pasa a unos 50 minutos.

## Prompt – No dejaba entrar como HSE
- Causa: la base local (PostgreSQL, puerto 5433) estaba apagada; fallaba cualquier cuenta. Se encendió con `npm run db:up`. Los 19 usuarios y sus roles están bien. Sin cambios de código.

## Prompt – Significado de las siglas HSE
- Consulta sobre la documentación. Sin cambios.

## Prompt – Indicadores HSE en el celular
- La API respondía bien; en pantallas menores de 1280 px `/hse` solo mostraba "Ábrela en una computadora".
- H01 ahora está disponible en el celular, en una columna, con gráficos adaptados. Actualizados CLAUDE.md, informe PC2 (§4.1 y §10.1), arquitectura, casos de uso y guías de prueba.

## Prompt – Guía de pruebas funcionales
- Nuevo `testing/plan-de-pruebas-funcionales.md`: casos por funcionalidad con resultado esperado y hoja de fallos.
- Hallazgo nuevo: el permiso "usar mi voz para reportar" no se aplica (el micrófono se abre igual). Anotado en `especificaciones.md`.
