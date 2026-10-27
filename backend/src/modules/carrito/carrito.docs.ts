import type { Operacion } from '../../docs/openapi.js';
import { agregarBody, cantidadBody, carritoHeaders, tokenObligatorio, varianteParams } from './carrito.schemas.js';

const etiqueta = 'Carrito';
const acceso: Operacion['acceso'] = 'opcional';
const headers = carritoHeaders;
const CARRITO = '`{ carrito: { tokenInvitado, lineas, resumen: { cantidadArticulos, subtotal, descuento, total } } }`';
const SOLO_CLIENTES = 'Un OPERADOR o ADMIN no tiene carrito (`PERMISO_DENEGADO`)';
const NO_ESTA = 'El producto no está en el carrito o ya no se vende (`NO_ENCONTRADO`)';
const SIN_EXISTENCIA = 'Pide más de lo disponible (`EXISTENCIA_INSUFICIENTE`, el mensaje dice cuántas hay)';
const DUENO =
  'Con sesión de cliente se usa su carrito. Sin sesión, el carrito de invitado se identifica con la cabecera `X-Carrito-Token`.';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/carrito',
    etiqueta,
    resumen: 'Ver el carrito',
    descripcion: `${DUENO} Sin carrito devuelve uno vacío. Cada línea trae \`problema\` (\`NO_DISPONIBLE\` o \`EXISTENCIA_INSUFICIENTE\`) si no se podría pagar; lo que ya no se vende no suma al total.`,
    acceso,
    headers,
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES },
  },
  {
    metodo: 'post',
    ruta: '/carrito/items',
    etiqueta,
    resumen: 'Agregar un producto',
    descripcion: `${DUENO} Si el producto ya está, se suman las unidades. Un invitado sin token recibe uno nuevo en \`tokenInvitado\`: guárdelo y envíelo en las siguientes peticiones.`,
    acceso,
    headers,
    body: agregarBody,
    ejemplo: { idVariante: 1, cantidad: 2 },
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES, 404: 'La variante no existe o no está a la venta (`NO_ENCONTRADO`)', 422: SIN_EXISTENCIA },
  },
  {
    metodo: 'put',
    ruta: '/carrito/items/:idVariante',
    etiqueta,
    resumen: 'Cambiar la cantidad',
    acceso,
    headers,
    params: varianteParams,
    body: cantidadBody,
    ejemplo: { cantidad: 3 },
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES, 404: NO_ESTA, 422: SIN_EXISTENCIA },
  },
  {
    metodo: 'delete',
    ruta: '/carrito/items/:idVariante',
    etiqueta,
    resumen: 'Quitar un producto',
    acceso,
    headers,
    params: varianteParams,
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES, 404: 'El producto no está en el carrito (`NO_ENCONTRADO`)' },
  },
  {
    metodo: 'delete',
    ruta: '/carrito',
    etiqueta,
    resumen: 'Vaciar el carrito',
    acceso,
    headers,
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES },
  },
  {
    metodo: 'post',
    ruta: '/carrito/fusionar',
    etiqueta,
    resumen: 'Pasar el carrito de invitado al cliente',
    descripcion:
      'Se llama justo después de iniciar sesión. Suma las cantidades sin pasar de lo disponible y descarta lo que ya no se vende. El token de invitado deja de servir; repetir la llamada no duplica nada.',
    acceso: ['CLIENTE'],
    headers: tokenObligatorio,
    respuestas: { 200: CARRITO },
  },
];
