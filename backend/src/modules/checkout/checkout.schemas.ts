import { z } from 'zod';
import { id, montoNoNegativo } from '../../http/esquemas.js';

export const iniciarBody = z.object({ idDireccion: id });

/** Un UUID nuevo por intento de pago; repetir la misma petición con la misma clave no cobra dos veces. */
export const pagarHeaders = z.object({
  'idempotency-key': z
    .string('Falta la cabecera Idempotency-Key (un UUID por intento de pago)')
    .pipe(z.uuid('Idempotency-Key debe ser un UUID')),
});

export const pagarBody = z.object({
  /** Lo que el cliente vio en pantalla: si no coincide con el total congelado, no se cobra. */
  totalEsperado: montoNoNegativo,
  // Pasarela simulada: solo se reciben los últimos 4 dígitos, nunca el número completo.
  tarjeta: z.object({
    ultimosDigitos: z.string('Indique los últimos 4 dígitos').regex(/^\d{4}$/, 'Deben ser 4 dígitos'),
  }),
});

export type PagarBody = z.infer<typeof pagarBody>;
