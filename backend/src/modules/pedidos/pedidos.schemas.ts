import { z } from 'zod';
import { fechaConZona, id, numeroOpcional, paginacion } from '../../http/comunes.js';

const MAX_INT = 2_147_483_647;

export const ESTADOS_PEDIDO = [
  'PendientePago',
  'Pagado',
  'EnPreparacion',
  'Despachado',
  'Entregado',
  'Cancelado',
  'DevueltoParcial',
  'Devuelto',
] as const;
const estado = z.enum(ESTADOS_PEDIDO, `Estado no válido: ${ESTADOS_PEDIDO.join(', ')}`);

/** Un cliente siempre ve solo los suyos: `idCliente` lo ignora la base. */
export const pedidosQuery = z.object({
  estado: estado.optional(),
  idCliente: numeroOpcional(z.number().int('Id no válido').positive('Id no válido').max(MAX_INT, 'Id no válido')),
  desde: fechaConZona.optional(),
  hasta: fechaConZona.optional(),
  ...paginacion,
});

export const cambiarEstadoBody = z.object({
  estado,
  comentario: z.string().trim().max(250, 'Máximo 250 caracteres').optional(),
});

export const devolucionBody = z.object({
  motivo: z.string('Indique el motivo').trim().min(1, 'Indique el motivo').max(250, 'Máximo 250 caracteres'),
  lineas: z
    .array(
      z.object({
        idPedidoDetalle: id,
        cantidad: z.number('Debe ser un número').int('Debe ser un entero').min(1, 'Mínimo 1').max(1000, 'Máximo 1000'),
      }),
    )
    .min(1, 'Indique al menos una línea')
    .max(100, 'Máximo 100 líneas'),
});

export type PedidosQuery = z.infer<typeof pedidosQuery>;
export type CambiarEstadoBody = z.infer<typeof cambiarEstadoBody>;
export type DevolucionBody = z.infer<typeof devolucionBody>;
