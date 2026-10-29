import type { Operacion } from '../../docs/openapi.js';
import { idParams } from '../../http/esquemas.js';
import { cuponActualizarBody, cuponBody, cuponesQuery } from './cupones.schemas.js';

const etiqueta = 'Cupones';
const acceso: Operacion['acceso'] = ['ADMIN'];
const NO_EXISTE = 'No existe (`NO_ENCONTRADO`)';
const ejemplo = {
  descripcion: '15 % en toda la tienda',
  tipo: 'PORCENTAJE',
  valor: 15,
  vigenteDesde: '2026-11-01T00:00:00-06:00',
  vigenteHasta: '2026-11-30T23:59:59-06:00',
  montoMinimo: 200,
  limiteTotal: 100,
  limitePorCliente: 1,
  idCategoria: null,
};

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/admin/cupones',
    etiqueta,
    resumen: 'Listar cupones',
    descripcion: 'Busca por código o descripción. `estado` es VIGENTE, PROGRAMADO, VENCIDO, AGOTADO o INACTIVO.',
    acceso,
    query: cuponesQuery,
    respuestas: { 200: '`{ items, page, pageSize, total }`' },
  },
  {
    metodo: 'post',
    ruta: '/admin/cupones',
    etiqueta,
    resumen: 'Crear cupón',
    descripcion:
      'PORCENTAJE (hasta 100) o MONTO fijo. Con `idCategoria` solo descuenta los productos de esa categoría y el mínimo se mide contra ellos. Los límites `null` son ilimitados.',
    acceso,
    body: cuponBody,
    ejemplo: { codigo: 'NOVIEMBRE15', ...ejemplo },
    respuestas: { 201: '`{ cupon }`', 409: 'Ya existe un cupón con ese código (`CUPON_DUPLICADO`)' },
  },
  {
    metodo: 'get',
    ruta: '/admin/cupones/:id',
    etiqueta,
    resumen: 'Detalle de un cupón',
    acceso,
    params: idParams,
    respuestas: { 200: '`{ cupon }`', 404: NO_EXISTE },
  },
  {
    metodo: 'put',
    ruta: '/admin/cupones/:id',
    etiqueta,
    resumen: 'Modificar o desactivar cupón',
    descripcion: 'El código no cambia. El límite total no puede quedar por debajo de los usos actuales.',
    acceso,
    params: idParams,
    body: cuponActualizarBody,
    ejemplo: { ...ejemplo, activo: true },
    respuestas: { 200: '`{ cupon }`', 404: NO_EXISTE },
  },
  {
    metodo: 'delete',
    ruta: '/admin/cupones/:id',
    etiqueta,
    resumen: 'Eliminar o desactivar cupón',
    descripcion: 'Con usos o pedidos se desactiva; sin historial se borra y se quita de los carritos.',
    acceso,
    params: idParams,
    respuestas: { 200: '`{ accion: "ELIMINADO" | "DESACTIVADO" }`', 404: NO_EXISTE },
  },
];
