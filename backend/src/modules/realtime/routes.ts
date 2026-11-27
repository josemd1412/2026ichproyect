/**
 * Módulo realtime (BE2): monta las salas y la presencia sobre `app.io` (Socket.IO de B3).
 * No expone rutas HTTP; otros módulos emiten eventos con las funciones de `index.ts`.
 */
import { getPrisma } from '../../db/client';
import type { AppModule } from '../../plugins/modules';
import { peekRealtimeService, RealtimeService, setRealtimeService } from './service';

const realtimeModule: AppModule = async (app) => {
  const service = new RealtimeService(app.io, getPrisma(), app.log);
  service.attach();
  setRealtimeService(service);

  app.addHook('onClose', async () => {
    if (peekRealtimeService() === service) setRealtimeService(null);
  });
};

export default realtimeModule;
