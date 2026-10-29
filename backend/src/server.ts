import { crearApp } from './app.js';
import { env } from './config/env.js';
import { cerrarPool } from './db/pool.js';
import { iniciarLiberacionDeReservas } from './jobs/reservas.js';
import { logger } from './logger.js';

const servidor = crearApp().listen(env.API_PORT, () => {
  logger.info(`API escuchando en el puerto ${env.API_PORT}`);
});
const detenerReservas = iniciarLiberacionDeReservas();

async function apagar(senal: string) {
  logger.info(`${senal} recibido, cerrando`);
  detenerReservas();
  // Primero se deja terminar lo que está en curso; después se cierra la conexión a la base.
  await new Promise<void>((listo) => servidor.close(() => listo()));
  await cerrarPool();
  logger.info('API detenida');
  process.exit(0);
}

process.on('SIGTERM', () => void apagar('SIGTERM'));
process.on('SIGINT', () => void apagar('SIGINT'));
