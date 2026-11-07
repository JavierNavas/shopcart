import { z } from 'zod';
import {
  dinero,
  fechaConZona,
  id,
  montoNoNegativo,
  ordenQuery,
  paginacion,
  versionEdicion,
} from '../../http/esquemas.js';

// Las fechas llevan zona horaria para que no haya dudas de cuándo empieza y termina el cupón.
const fecha = fechaConZona;
const limite = z.number().int('Debe ser un entero').positive('Debe ser mayor que cero').max(1_000_000).nullish();

const datos = z.object({
  descripcion: z.string().trim().max(250, 'Máximo 250 caracteres').nullish(),
  tipo: z.enum(['PORCENTAJE', 'MONTO'], 'Debe ser PORCENTAJE o MONTO'),
  valor: dinero,
  vigenteDesde: fecha,
  vigenteHasta: fecha,
  montoMinimo: montoNoNegativo.default(0),
  limiteTotal: limite,
  limitePorCliente: limite,
  idCategoria: id.nullish(),
});

type Datos = z.infer<typeof datos>;
const reglas = <T extends z.ZodType<Datos>>(esquema: T) =>
  esquema
    .refine((c) => c.tipo !== 'PORCENTAJE' || c.valor <= 100, {
      message: 'Un porcentaje va de 0 a 100',
      path: ['valor'],
    })
    .refine((c) => c.vigenteHasta > c.vigenteDesde, {
      message: 'Debe ser posterior a vigenteDesde',
      path: ['vigenteHasta'],
    });

export const cuponBody = reglas(
  datos.extend({
    codigo: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,30}$/, 'De 3 a 30 letras sin acento, números, guion o guion bajo')
      .transform((c) => c.toUpperCase()),
  }),
);

/** El código no se modifica: lo guardan los pedidos que lo usaron. */
export const cuponActualizarBody = reglas(datos.extend({ activo: z.boolean('Debe ser true o false'), versionEdicion }));

export const cuponesQuery = z.object({
  q: z.string().trim().max(100).optional(),
  activo: z.stringbool().optional(),
  ...paginacion,
  ...ordenQuery(
    { codigo: 'Codigo', vigenteHasta: 'VigenteHasta', usosActuales: 'UsosActuales', creadoEn: 'CreadoEn' },
    'creadoEn',
    'desc',
  ),
});

export const aplicarCuponBody = z.object({ codigo: z.string().trim().min(1, 'Es obligatorio').max(30) });

export type CuponBody = z.infer<typeof cuponBody>;
export type CuponActualizarBody = z.infer<typeof cuponActualizarBody>;
export type CuponesQuery = z.infer<typeof cuponesQuery>;
