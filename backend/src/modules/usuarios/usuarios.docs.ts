import type { Operacion } from '../../docs/openapi.js';
import { idParams } from '../../http/esquemas.js';
import { crearBody, estadoBody, listarQuery, rolBody } from './usuarios.schemas.js';

const etiqueta = 'Usuarios';
const acceso: Operacion['acceso'] = ['ADMIN'];
const ULTIMO_ADMIN = 'No se puede dejar el sistema sin administradores activos (`ULTIMO_ADMIN`)';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/usuarios',
    etiqueta,
    resumen: 'Listar usuarios',
    descripcion: 'Filtros por texto (correo o nombre), rol y estado; paginado y ordenado.',
    acceso,
    query: listarQuery,
    respuestas: { 200: '`{ items, page, pageSize, total }`' },
  },
  {
    metodo: 'post',
    ruta: '/usuarios',
    etiqueta,
    resumen: 'Crear usuario con cualquier rol',
    acceso,
    body: crearBody,
    ejemplo: {
      correo: 'bodega@shopcart.gt',
      contrasena: 'Bodega123',
      nombres: 'Luis',
      apellidos: 'Pérez',
      rol: 'OPERADOR',
    },
    respuestas: { 201: '`{ usuario }`', 409: 'El correo ya está registrado (`CORREO_EN_USO`)' },
  },
  {
    metodo: 'get',
    ruta: '/usuarios/:id',
    etiqueta,
    resumen: 'Detalle de un usuario',
    acceso,
    params: idParams,
    respuestas: { 200: '`{ usuario }`', 404: 'No existe (`NO_ENCONTRADO`)' },
  },
  {
    metodo: 'patch',
    ruta: '/usuarios/:id/estado',
    etiqueta,
    resumen: 'Activar o desactivar',
    descripcion: 'Desactivar cierra todas las sesiones del usuario.',
    acceso,
    params: idParams,
    body: estadoBody,
    ejemplo: { activo: false },
    respuestas: { 200: '`{ usuario }`', 404: 'No existe (`NO_ENCONTRADO`)', 422: ULTIMO_ADMIN },
  },
  {
    metodo: 'patch',
    ruta: '/usuarios/:id/rol',
    etiqueta,
    resumen: 'Cambiar el rol',
    descripcion: 'Cierra las sesiones del usuario para que el nuevo rol aplique de inmediato.',
    acceso,
    params: idParams,
    body: rolBody,
    ejemplo: { rol: 'OPERADOR' },
    respuestas: { 200: '`{ usuario }`', 404: 'No existe (`NO_ENCONTRADO`)', 422: ULTIMO_ADMIN },
  },
];
