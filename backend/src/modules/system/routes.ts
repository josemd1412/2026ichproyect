/**
 * Módulo system (BE1): registra la comprobación de la base de datos en `GET /api/health`.
 * `checkDb()` ejecuta `SELECT 1`; su `error` se informa como `down` (formato de B3).
 */
import { checkDb, getPrisma } from '../../db/client';
import type { AppModule } from '../../plugins/modules';

const systemModule: AppModule = async (app) => {
  app.health.register('db', async () => ((await checkDb(getPrisma())) === 'ok' ? 'ok' : 'down'));
};

export default systemModule;
