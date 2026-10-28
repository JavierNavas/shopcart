import { logger } from '../logger.js';
import { liberarReservasVencidas } from '../modules/checkout/checkout.repository.js';

// RF-07: una reserva vencida libera la existencia sin intervención manual (ADR-05).
// El pago además revisa el vencimiento por su cuenta, así no depende de que el job ya haya pasado.
export function iniciarLiberacionDeReservas(cadaMs = 60_000): () => void {
  const ejecutar = async () => {
    try {
      const liberados = await liberarReservasVencidas();
      if (liberados > 0) logger.info({ liberados }, 'Reservas vencidas liberadas');
    } catch (err) {
      logger.error({ err }, 'No se pudieron liberar las reservas vencidas');
    }
  };
  const temporizador = setInterval(() => void ejecutar(), cadaMs);
  temporizador.unref();
  return () => clearInterval(temporizador);
}
