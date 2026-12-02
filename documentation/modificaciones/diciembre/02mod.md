# Modificaciones – 02/12/2026

## Prompt – Entregables de la PC4
- Verificación en ejecución: 691 tests (2 omitidos), lint, typecheck, build, recorrido con Playwright (voz simulada), offline y sincronización, vocabulario, emoción, CSV y Ollama.
- Nuevo en `entregables/pc4/`: informe `.docx`, dos `mi-aporte` `.docx`, dos guiones de video `.md` y `capturas/`.
- `README.md`: añadidos los pasos de migración y seed en la instalación.
- **Fallo detectado, sin corregir:** `npm start` resuelve una `DATABASE_URL` relativa contra la raíz (`backend/src/db/database-url.ts` dentro del bundle) y tampoco carga el `.env`.

## Prompt – Guiones del video con teoría del curso
- Reescritos los dos guiones de `entregables/pc4/`: 2 minutos por integrante, con columna del tema de clase aplicado (lecciones 2–7 y 10–13).

## Prompt – Carpeta de pruebas
- Nueva `documentation/testing/`: guía con las 19 credenciales verificadas, QR en PNG, hoja imprimible y recorrido de demostración.

## Prompt – Reflexiones personales
- Borradores de reflexión en los dos `mi-aporte` (ahora con nombres y códigos), pendientes de que cada alumno los ajuste.

## Prompt – Guía de despliegue
- Nueva `documentation/despliegue.md`: Render (backend), Vercel (frontend) y Supabase. No probada; requiere pasar a PostgreSQL en una rama `deploy`.

## Prompt – Micrófono con un toque
- El micrófono se abre con un toque y se cierra con otro (antes: mantener presionado), con cierre automático a los 30 s. Código, tests, capturas P02/P03/P05, HU-02, RF-03, casos de uso y guiones actualizados. El botón de EMERGENCIA sigue exigiendo mantener 2 s.
