# SafeMine Hands-Free

> **Estado: prototipo funcional (avance PC3).** 15 de 16 pantallas programadas (interfaz celular completa, S01 completo en desktop y H01) y las 23 HU Must + Should con código. Evidencia en el [informe PC3](documentation/entregables/informe-avance-pc3.md) y avance en el [grafo de tareas](documentation/grafo.md).

PWA _voice-first_ para reportar riesgos de seguridad en minería y construcción **sin usar las manos**. El operario describe el riesgo por voz, el sistema lo clasifica (tipo, zona, severidad) con un LLM y reglas de respaldo, y el supervisor lo recibe en tiempo real. Proyecto del curso **CC451 Interacción Humano Computador** (UNI, 2026-2), Tema 18.

Una sola PWA con dos interfaces, _**mobile-first**_:

- 📱 **Celular (prioritaria):** operario (P00–P09) y supervisor en campo.
- 💻 **Desktop:** supervisor en la caseta e ingeniero HSE.

## Stack

| Capa         | Tecnología                                                                                       |
| :----------- | :----------------------------------------------------------------------------------------------- |
| Frontend     | React + Vite + `vite-plugin-pwa`, React Router, Zustand, `idb` (cola offline), Socket.IO client  |
| Backend      | Node.js 22 + Fastify (`fastify-type-provider-zod`, `@fastify/*`), Socket.IO, Prisma + PostgreSQL |
| LLM          | Capa `LlmProvider`: Anthropic (Claude), Ollama (local) o _mock_ (`LLM_PROVIDER`)                 |
| Compartido   | `@safemine/shared`: tipos y esquemas Zod del contrato de la API y de los eventos WebSocket       |
| Herramientas | TypeScript estricto, Vitest, ESLint (_flat config_) + Prettier, npm workspaces                   |

## Estructura

```
├── shared/     @safemine/shared   – tipos y esquemas Zod (se consume como fuente TS)
├── backend/    @safemine/backend  – Fastify + Socket.IO; sirve también la PWA compilada
├── frontend/   @safemine/frontend – PWA React + Vite
└── documentation/                 – propuesta, informes, arquitectura, roadmap
```

### Cómo se compila `shared`

`@safemine/shared` **no se compila por separado**: su `package.json` exporta directamente `src/index.ts`.

- **Frontend:** Vite lo procesa como cualquier otro archivo TypeScript del proyecto.
- **Backend en desarrollo:** `tsx` ejecuta el TypeScript sin paso de compilación.
- **Backend en producción:** `tsup` empaqueta `src/server.ts` en `backend/dist/` e **incluye** el código de `@safemine/shared` (`noExternal`). Las demás dependencias quedan externas y se resuelven desde `node_modules`.
- **`npm run build` en `shared`** solo verifica los tipos (`tsc --noEmit`).

## Requisitos

- Node.js 22 o superior y npm 10.
- PostgreSQL 14 o superior instalado (basta con sus programas `initdb`, `pg_ctl` y `psql`; no hace falta Docker ni activar el servicio del sistema). En Arch: `sudo pacman -S postgresql`; en Debian/Ubuntu: `sudo apt install postgresql`.
- Opcional: [Ollama](https://ollama.com) para el modo 100 % local, o una API key de Anthropic.

## Instalación y uso

```bash
npm install            # instala los tres workspaces
cp .env.example .env   # ajusta las variables (por defecto LLM_PROVIDER=mock)
npm run db:setup       # crea la base PostgreSQL local, aplica las migraciones y carga datos simulados
npm run dev            # backend (tsx watch, :3000) y frontend (Vite, :5173) en paralelo
```

La base local es un clúster propio del proyecto en `${XDG_DATA_HOME:-~/.local/share}/safemine-pg`, en el puerto 5433 (cámbialo con `SAFEMINE_PG_PORT` y ajusta `DATABASE_URL`). Solo escucha en `127.0.0.1` y sin contraseña: es para desarrollo. Después de reiniciar la máquina basta con `npm run db:up`.

Si ya tenías un `.env`, cambia su `DATABASE_URL` por la de `.env.example`.

`npm test` no usa esa base ni la del `.env`: levanta un PostgreSQL desechable y lo borra al terminar. Para usar un servidor propio, define `TEST_DATABASE_URL` (con un usuario que pueda crear bases).

| Script              | Qué hace                                                                                        |
| :------------------ | :---------------------------------------------------------------------------------------------- |
| `npm run db:setup`  | Base local: la enciende, aplica las migraciones y carga datos simulados.                        |
| `npm run db:up`     | Enciende la base local (`db:down` la apaga y `db:status` muestra su estado).                    |
| `npm run dev`       | Levanta backend y frontend en paralelo (`concurrently`).                                        |
| `npm run build`     | Compila `shared` (verificación de tipos), `backend` (`tsup`) y `frontend` (`vite build`).       |
| `npm start`         | Ejecuta el backend compilado (`backend/dist/server.js`).                                        |
| `npm test`          | Ejecuta Vitest en los tres workspaces.                                                          |
| `npm run lint`      | ESLint en todo el monorepo.                                                                     |
| `npm run format`    | Formatea el código con Prettier (`format:check` solo verifica).                                 |
| `npm run typecheck` | `tsc --noEmit` en cada workspace.                                                               |
| `npm run seed`      | Carga datos simulados: usuarios, 3 zonas, 2 turnos, protocolos, ≥ 60 reportes y ≥ 100 términos. |
| `npm run simulate`  | Envía reportes simulados en vivo a una sala (`npm run simulate -- --ayuda`).                    |
| `npm run capturas`  | Regenera las capturas de la PC3 con Chromium del sistema ([guía](scripts/capturas/README.md)).  |

> HTTPS es obligatorio para usar el micrófono en el celular. Configuración con `mkcert`: [`frontend/README.md`](frontend/README.md#https-local-necesario-para-el-micrófono-en-el-celular).

## Documentación

- [Propuesta e historias de usuario](documentation/propuesta.md)
- [Casos de uso](documentation/requerimentos/casos-de-uso.md)
- [Informe de avance PC2](documentation/entregables/informe-avance-pc2.md)
- [Informe de avance PC3](documentation/entregables/informe-avance-pc3.md)
- [Arquitectura](documentation/desing/arquitectura.md)
- [Guía de voz](documentation/desing/guia-de-voz.md)
- [Plan de evaluación](documentation/evaluacion/plan-evaluacion.md)
- [Hoja de ruta](documentation/roadmap.md)
- [Grafo de tareas](documentation/grafo.md)

## Licencia

[MIT](LICENSE) © 2026 Equipo SafeMine Hands-Free – CC451 UNI.
