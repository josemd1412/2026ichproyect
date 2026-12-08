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

## Prompt – Brigada y errores de `testing/sobre-testing.md`
- **Brigada:** no tenía sala y no veía nada. Ahora ve las alertas de peligro de todas las zonas (`GET /api/rooms/brigada/reports`) y solo da "Recibido".
- **Orden de alertas:** primero peligro y luego el resto; en cada grupo, la más reciente (HU-15, RF-14).
- **Diseño distinto según usuario:** OP003, OP007 y SUP003 tenían tema "sol"; pasan a claro (seed y migración `20261208120000_demo_tema_claro`, aplicada en local).
- **Ingreso:** el teclado se adapta al tamaño del celular.
- **Voz:** "envíalo sí", "lo confirmo sí" y similares ya confirman.
- **Semáforo:** Enviar, Corregir y Cancelar fijos abajo (EV4-01).

## Prompt – HSE no se veía en el celular del despliegue
- Verificado https://2026ichproyect.vercel.app a 360 px: sirve la versión nueva y HSE muestra los indicadores. La causa probable es la versión anterior guardada en el celular (PWA). Sin cambios de código.

## Prompt – Brigada: orden y asignaciones del supervisor
- La brigada ordena por **última modificación**, no por hora de creación. Su propio "Recibido" no reordena.
- Asignar a "Brigada de emergencia" ahora le llega con **aviso a pantalla completa** y la acción pedida, sea cual sea el color (antes solo veía las rojas y sin aviso).
- Sin cambios de base de datos.

## Prompt – Pruebas en el despliegue (celular)
- Recorrido en Chrome sobre https://2026ichproyect.vercel.app: resultados en `testing/resultados-despliegue-08-12.md`. 13 fallos (4 altos). Sin cambios de código.

## Prompt – Corrección de los 13 fallos del despliegue
- Emergencia sin señal se guarda y se envía; permiso de voz respetado; aviso del supervisor y alerta a pantalla completa legibles; Emergencia siempre visible.
- Corregir a un tipo de peligro sube la severidad; todos los tipos al corregir; la severidad del supervisor manda en emergencias.
- La PWA se actualiza sola; "Cambiar" limpia el código; texto de bienvenida; aviso de "sin señal" se retira; fecha en Mis reportes.
- 748 pruebas en verde. Sin cambios de base de datos. Pendiente de commit y push.
