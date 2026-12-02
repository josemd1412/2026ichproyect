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

## Prompt – Guion de exposición
- Nuevo `documentation/testing/guion-exposicion.md` para presentar las pantallas principales entre 2 alumnos.

## Prompt – Despliegue
- Rama `deploy`: quitado el import de SQLite sin usar en `db/client.ts`; añadido `vercel.json` (falta poner la URL de Render).
- Añadido `frontend/vercel.json` para desplegar en Vercel con *Root Directory* `frontend`.
- `frontend/vercel.json`: `installCommand` desde la raíz (en Vercel faltaba `tsc`).
- `frontend/vercel.json`: regla propia para `/socket.io/` (devolvía la portada y no llegaban las alertas).
