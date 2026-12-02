# Guía de despliegue: Render + Vercel + Supabase

> **Estado:** guía escrita a partir del código; **este despliegue no se ha probado**. El proyecto usa SQLite, así que Supabase (PostgreSQL) exige los cambios del paso 1. Hazlos en una rama aparte.

```
Navegador ─► Vercel (PWA) ──/api y /socket.io (rewrite)──► Render (Fastify) ──► Supabase (PostgreSQL)
```

## 0. Requisitos
- Cuentas en Supabase, Render y Vercel, y el repositorio en GitHub.
- Node 22.

## 1. Pasar de SQLite a PostgreSQL

```bash
git checkout -b deploy
npm install @prisma/adapter-pg@^7 -w @safemine/backend
```

`backend/prisma/schema.prisma`:
```prisma
datasource db {
  provider = "postgresql"
}
```

`backend/src/db/client.ts` (cambia el *import* y la función):
```ts
import { PrismaPg } from '@prisma/adapter-pg';

export function createPrismaClient(databaseUrl?: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: resolveDatabaseUrl(databaseUrl) });
  return new PrismaClient({ adapter });
}
```

Las migraciones actuales son de SQLite y hay que regenerarlas (paso 2).

Los tests usan SQLite y **fallarán en esta rama**. Mantén `main` como está.

## 2. Supabase
1. *New project*; guarda la contraseña.
2. *Connect* → copia la cadena **Session pooler** (puerto 5432). La conexión directa usa IPv6 y desde Render suele fallar.
3. Crea las tablas y los datos desde tu laptop:

```bash
export DATABASE_URL='postgresql://postgres.<ref>:<clave>@<host>.pooler.supabase.com:5432/postgres'
rm -rf backend/prisma/migrations
(cd backend && npx prisma migrate dev --name init_postgres)
npm run seed
```

4. Sube los cambios: `git add backend package-lock.json && git commit -m "deploy: PostgreSQL" && git push -u origin deploy`.

Si la clave tiene `@`, `#` o `/`, codifícala en la URL. Si aparece un error de certificado, añade `?uselibpqcompat=true&sslmode=require`.

El API de datos de Supabase puede exponer las tablas de `public`. La app no lo usa: desactívalo en la configuración del proyecto.

Los PIN del seed son públicos. Usa este despliegue solo con datos simulados.

## 3. Render (backend)
*New → Web Service* → tu repositorio.

| Campo | Valor |
| :--- | :--- |
| Branch | `deploy` |
| Root Directory | (vacío: raíz del monorepo) |
| Build Command | `npm ci --include=dev && npm run build -w @safemine/backend` |
| Start Command | `npm run db:deploy -w @safemine/backend && npm start` |
| Health Check Path | `/api/health` |

Variables de entorno:

| Variable | Valor |
| :--- | :--- |
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | la cadena del *Session pooler* |
| `JWT_SECRET` | salida de `openssl rand -hex 32` |
| `LLM_PROVIDER` | `mock` (o `anthropic`) |
| `ANTHROPIC_API_KEY` | solo con `anthropic` |

No definas `PORT`: lo pone Render. Ollama local no está disponible allí.

Comprueba: `https://TU-SERVICIO.onrender.com/api/health`.

## 4. Vercel (frontend)
Crea `vercel.json` en la raíz (cambia `TU-SERVICIO`), haz *commit* y *push* en `deploy`:

```json
{
  "installCommand": "npm ci --include=dev",
  "buildCommand": "npm run build -w @safemine/frontend",
  "outputDirectory": "frontend/dist",
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://TU-SERVICIO.onrender.com/api/:path*" },
    { "source": "/socket.io/:path*", "destination": "https://TU-SERVICIO.onrender.com/socket.io/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

*Add New → Project* → importa el repositorio; *Framework Preset*: **Other**; *Root Directory*: la raíz. Usa `deploy` como rama de producción.

Con los *rewrites* el navegador ve un solo origen: no hace falta CORS ni cambiar el frontend.

**Tiempo real:** el proxy de Vercel puede no admitir WebSocket; Socket.IO queda entonces en *long-polling*. Comprueba la alerta S02. Si falla o se retrasa, la salida simple es usar la URL de Render, que ya sirve la PWA si cambias el Build Command a `npm ci --include=dev && npm run build`.

## 5. Verificación
- [ ] `/api/health` responde `ok` desde la URL de Vercel.
- [ ] Ingreso con OP001 / 1111 y SUP001 / 2222.
- [ ] Un reporte rojo de OP001 abre la alerta del supervisor.
- [ ] La app se instala y abre sin red.
- [ ] El micrófono funciona (Vercel ya da HTTPS).

## Antes de una demo
En el plan gratuito, Render suspende el servicio tras un rato sin uso y la primera petición tarda alrededor de un minuto. Supabase pausa los proyectos inactivos. Abre `/api/health` unos minutos antes.
