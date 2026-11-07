import { z } from 'zod';
import { ordenQuery, paginacion } from '../../http/esquemas.js';

const cantidad = z.number('Debe ser un número').int('Debe ser un entero').min(-1_000_000).max(1_000_000);
const motivo = z.string().trim().max(250, 'Máximo 250 caracteres');

export const entradaBody = z.object({
  cantidad: cantidad.positive('La cantidad de una entrada debe ser mayor que cero'),
  motivo: motivo.optional(),
});

// RF-03-AC2: el ajuste exige motivo. La cantidad lleva signo (+ suma, − resta).
export const ajusteBody = z.object({
  cantidad: cantidad.refine((n) => n !== 0, 'La cantidad no puede ser cero'),
  motivo: motivo.min(1, 'El motivo es obligatorio en un ajuste'),
});

export const kardexQuery = z.object({ ...paginacion });

export const existenciasQuery = z.object({
  busqueda: z.string().trim().max(100).optional(),
  soloAgotados: z.stringbool().default(false),
  idVariante: z.coerce.number().int().positive().max(2147483647).optional(),
  ...paginacion,
  ...ordenQuery(
    { sku: 'SKU', producto: 'NombreProducto', existenciaDisponible: 'ExistenciaDisponible' },
    'existenciaDisponible',
    'asc',
  ),
});

export type EntradaBody = z.infer<typeof entradaBody>;
export type AjusteBody = z.infer<typeof ajusteBody>;
export type ExistenciasQuery = z.infer<typeof existenciasQuery>;
