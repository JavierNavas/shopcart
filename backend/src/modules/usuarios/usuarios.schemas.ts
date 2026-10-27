import { z } from 'zod';
import { contrasenaSegura, correo, nombre } from '../auth/auth.schemas.js';

// Tope de INT en SQL Server: un id mayor no existe y no debe llegar al driver.
const MAX_INT = 2_147_483_647;

const rol = z.enum(['CLIENTE', 'OPERADOR', 'ADMIN'], 'Rol no válido');

export const idParams = z.object({ id: z.coerce.number().int().positive('Id no válido').max(MAX_INT, 'Id no válido') });

export const crearBody = z.object({
  correo,
  contrasena: contrasenaSegura,
  nombres: nombre,
  apellidos: nombre,
  rol,
});

export const estadoBody = z.object({ activo: z.boolean('Debe ser true o false') });
export const rolBody = z.object({ rol });

// sort/order se traducen a la lista blanca del SP; cualquier otro valor es 400 aquí mismo.
const ORDEN = { correo: 'Correo', nombres: 'Nombres', creadoEn: 'CreadoEn' } as const;

export const listarQuery = z.object({
  busqueda: z.string().trim().max(100).optional(),
  rol: rol.optional(),
  activo: z.stringbool().optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .enum(Object.keys(ORDEN) as [keyof typeof ORDEN, ...(keyof typeof ORDEN)[]])
    .default('creadoEn')
    .transform((campo) => ORDEN[campo]),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export type CrearBody = z.infer<typeof crearBody>;
export type ListarQuery = z.infer<typeof listarQuery>;
