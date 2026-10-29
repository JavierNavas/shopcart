import { z } from 'zod';
import { id } from '../../http/esquemas.js';

const cantidad = z.number('Debe ser un número').int('Debe ser un entero').min(1, 'Mínimo 1').max(1000, 'Máximo 1000');

/** El invitado se identifica con el token que le devolvió el primer "agregar". */
export const carritoHeaders = z.object({
  'x-carrito-token': z.uuid('El token del carrito no es válido').optional(),
});

export const tokenObligatorio = z.object({
  'x-carrito-token': z.uuid('El token del carrito no es válido'),
});

export const agregarBody = z.object({ idVariante: id, cantidad });
export const cantidadBody = z.object({ cantidad });
export const varianteParams = z.object({ idVariante: id });

export type AgregarBody = z.infer<typeof agregarBody>;
