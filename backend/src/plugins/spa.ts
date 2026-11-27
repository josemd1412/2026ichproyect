/**
 * Sirve la PWA compilada (`frontend/dist`) desde el mismo proceso (D1, §10).
 * Las rutas de la SPA que no existan como archivo reciben `index.html`; `/api/*` y
 * `/socket.io/*` nunca caen en el fallback y responden 404 en JSON.
 */
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const NON_SPA_PREFIXES = ['/api', '/socket.io'];

function isNonSpaPath(url: string): boolean {
  const path = url.split('?')[0] ?? url;
  return NON_SPA_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Registra los estáticos si existe `staticDir/index.html` y define el manejador 404.
 * Devuelve `true` si la PWA quedó servida.
 */
export async function registerSpa(app: FastifyInstance, staticDir: string): Promise<boolean> {
  const enabled = existsSync(join(staticDir, 'index.html'));

  if (enabled) {
    await app.register(fastifyStatic, { root: staticDir, wildcard: false });
  } else {
    app.log.info({ staticDir }, 'No se encontró la PWA compilada; solo se sirve la API.');
  }

  app.setNotFoundHandler((request, reply) => {
    const acceptsHtml = (request.headers.accept ?? '').includes('text/html');
    if (enabled && request.method === 'GET' && !isNonSpaPath(request.url) && acceptsHtml) {
      return reply.type('text/html').sendFile('index.html');
    }
    return reply.code(404).send({
      statusCode: 404,
      error: 'Not Found',
      message: `Ruta ${request.method} ${request.url} no encontrada.`,
    });
  });

  return enabled;
}
