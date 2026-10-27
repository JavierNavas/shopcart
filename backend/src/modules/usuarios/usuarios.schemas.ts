import { z } from 'zod';
import { contrasenaSegura } from '../auth/auth.schemas.js';

const rol = z.enum(['CLIENTE', 'OPERADOR', 'ADMIN'], 'Rol no válido');
const nombre = z.string().trim().min(1, 'Es obligatorio').max(100, 'Máximo 100 caracteres');

export const idParams = z.object({ id: z.coerce.number().int().positive('Id no válido') });

export const crearBody = z.object({
  correo: z.string().trim().toLowerCase().pipe(z.email('El correo no es válido').max(254)),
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
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .enum(Object.keys(ORDEN) as [keyof typeof ORDEN, ...(keyof typeof ORDEN)[]])
    .default('creadoEn')
    .transform((campo) => ORDEN[campo]),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export type CrearBody = z.infer<typeof crearBody>;
export type ListarQuery = z.infer<typeof listarQuery>;
