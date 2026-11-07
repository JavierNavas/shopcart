import { z } from 'zod';
import { numeroOpcional, ordenQuery, paginacion } from '../../http/esquemas.js';

/** Día de Guatemala (`YYYY-MM-DD`); viaja como DATE, sin hora ni zona. */
const dia = z.iso
  .date({ error: 'Fecha con formato YYYY-MM-DD, por ejemplo 2026-11-01' })
  .transform((texto) => new Date(`${texto}T00:00:00Z`));

/** Ambos días incluidos; sin fechas son los últimos 30 días. */
export const periodoQuery = z.object({ desde: dia.optional(), hasta: dia.optional() });

export const AGRUPACIONES = ['DIA', 'SEMANA', 'MES'] as const;
export const ventasQuery = periodoQuery.extend({
  agrupacion: z.enum(AGRUPACIONES, `Agrupación no válida: ${AGRUPACIONES.join(', ')}`).default('DIA'),
});

export const topProductosQuery = periodoQuery.extend({
  limite: numeroOpcional(z.number().int('Debe ser un entero').min(1, 'Mínimo 1').max(50, 'Máximo 50')),
});

/** Sin fechas no hay límite de periodo; `horas` por defecto es el parámetro HorasCarritoAbandonado. */
export const carritosQuery = periodoQuery.extend({
  horas: numeroOpcional(z.number().int('Debe ser un entero').min(1, 'Mínimo 1').max(8760, 'Máximo 8760')),
  ...paginacion,
  ...ordenQuery(
    { ultimaActividadEn: 'UltimaActividadEn', subtotal: 'Subtotal', cantidadArticulos: 'CantidadArticulos' },
    'ultimaActividadEn',
    'desc',
  ),
});

export type PeriodoQuery = z.infer<typeof periodoQuery>;
export type VentasQuery = z.infer<typeof ventasQuery>;
export type TopProductosQuery = z.infer<typeof topProductosQuery>;
export type CarritosQuery = z.infer<typeof carritosQuery>;
