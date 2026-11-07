import { z } from 'zod';
import { fechaConZona, idOpcional, numeroOpcional, ordenQuery, paginacion } from '../../http/esquemas.js';

export const MODULOS = ['Usuarios', 'Catalogo', 'Inventario', 'Cupones', 'Pedidos'] as const;
export const ACCIONES = ['CREAR', 'MODIFICAR', 'DESACTIVAR', 'REACTIVAR', 'CAMBIAR_ESTADO', 'ELIMINAR'] as const;

/** `desde` incluida, `hasta` excluida, con zona horaria (igual que en pedidos). */
export const bitacoraQuery = z.object({
  modulo: z.enum(MODULOS, `Módulo no válido: ${MODULOS.join(', ')}`).optional(),
  entidad: z.string().trim().min(1).max(50, 'Máximo 50 caracteres').optional(),
  idEntidad: numeroOpcional(
    z.number().int('Id no válido').positive('Id no válido').max(Number.MAX_SAFE_INTEGER, 'Id no válido'),
  ),
  idUsuario: idOpcional,
  accion: z.enum(ACCIONES, `Acción no válida: ${ACCIONES.join(', ')}`).optional(),
  desde: fechaConZona.optional(),
  hasta: fechaConZona.optional(),
  ...paginacion,
  ...ordenQuery({ fecha: 'Fecha', modulo: 'Modulo', accion: 'Accion' }, 'fecha', 'desc'),
});

export type BitacoraQuery = z.infer<typeof bitacoraQuery>;
