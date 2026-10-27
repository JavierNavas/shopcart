import { crearApp } from './app.js';
import { env } from './config/env.js';
import { cerrarPool } from './db/pool.js';
import { logger } from './logger.js';

const servidor = crearApp().listen(env.API_PORT, () => {
  logger.info(`API escuchando en el puerto ${env.API_PORT}`);
});

async function apagar(senal: string) {
  logger.info(`${senal} recibido, cerrando`);
  servidor.close();
  await cerrarPool();
  process.exit(0);
}

process.on('SIGTERM', () => void apagar('SIGTERM'));
process.on('SIGINT', () => void apagar('SIGINT'));
