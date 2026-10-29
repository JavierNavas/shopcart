import { logger } from '../logger.js';
import { liberarReservasVencidas } from '../modules/checkout/checkout.repository.js';

// RF-07: una reserva vencida libera la existencia sin intervención manual (ADR-05).
// El pago además revisa el vencimiento por su cuenta, así no depende de que el job ya haya pasado.
// Las corridas no se superponen: si una sigue en curso, ese turno se salta. Devuelve cómo detenerlo:
// deja de programar corridas y espera a la que esté en curso.
export function iniciarLiberacionDeReservas(cadaMs = 60_000, liberar = liberarReservasVencidas): () => Promise<void> {
  let enCurso: Promise<void> | undefined;
  const ejecutar = async () => {
    try {
      const liberados = await liberar();
      if (liberados > 0) logger.info({ liberados }, 'Reservas vencidas liberadas');
    } catch (err) {
      logger.error({ err }, 'No se pudieron liberar las reservas vencidas');
    }
  };
  const temporizador = setInterval(() => {
    enCurso ??= ejecutar().finally(() => (enCurso = undefined));
  }, cadaMs);
  temporizador.unref();
  return async () => {
    clearInterval(temporizador);
    await enCurso;
  };
}
