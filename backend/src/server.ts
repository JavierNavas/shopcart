import { crearApagado } from './apagado.js';
import { crearApp } from './app.js';
import { env } from './config/env.js';
import { cerrarPool } from './db/pool.js';
import { iniciarLiberacionDeReservas } from './jobs/reservas.js';
import { logger } from './logger.js';

const servidor = crearApp().listen(env.API_PORT, () => {
  logger.info(`API escuchando en el puerto ${env.API_PORT}`);
});
const apagar = crearApagado({ servidor, detenerTareas: iniciarLiberacionDeReservas(), cerrarPool, logger });

for (const senal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(senal, () => void apagar(senal).finally(() => process.exit(0)));
}
