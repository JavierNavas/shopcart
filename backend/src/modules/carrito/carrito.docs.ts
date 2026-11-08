import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './carrito.controller.js';

const etiqueta = 'Carrito';
const acceso: Operacion['acceso'] = 'opcional';
const CARRITO =
  '`{ carrito: { tokenInvitado, idCheckoutActivo, segundosReserva, lineas, cupon, resumen: { cantidadArticulos, subtotal, descuento, total } } }`';
const SOLO_CLIENTES = 'Un OPERADOR o ADMIN no tiene carrito (`PERMISO_DENEGADO`)';
const NO_ESTA = 'El producto no está en el carrito o ya no se vende (`NO_ENCONTRADO`)';
const SIN_EXISTENCIA = 'Pide más de lo disponible (`EXISTENCIA_INSUFICIENTE`, el mensaje dice cuántas hay)';
const DUENO =
  'Con sesión de cliente se usa su carrito. Sin sesión, el carrito de invitado se identifica con la cabecera `X-Carrito-Token`. Si `idCheckoutActivo` trae un número hay una reserva vigente: cualquier cambio real del carrito o de su cupón la libera, porque lo reservado deja de coincidir.';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/carrito',
    etiqueta,
    resumen: 'Ver el carrito',
    descripcion: `${DUENO} Sin carrito devuelve uno vacío. Cada línea trae \`problema\` (\`NO_DISPONIBLE\` o \`EXISTENCIA_INSUFICIENTE\`) si no se podría pagar; lo que ya no se vende no suma al total.`,
    acceso,
    controlador: controlador.obtener,
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES },
  },
  {
    metodo: 'post',
    ruta: '/carrito/items',
    etiqueta,
    resumen: 'Agregar un producto',
    descripcion: `${DUENO} Si el producto ya está, se suman las unidades. Un invitado sin token recibe uno nuevo en \`tokenInvitado\`: guárdelo y envíelo en las siguientes peticiones.`,
    acceso,
    controlador: controlador.agregar,
    ejemplo: { idVariante: 1, cantidad: 2 },
    respuestas: {
      200: CARRITO,
      403: SOLO_CLIENTES,
      404: 'La variante no existe o no está a la venta (`NO_ENCONTRADO`)',
      422: SIN_EXISTENCIA,
    },
  },
  {
    metodo: 'put',
    ruta: '/carrito/items/:idVariante',
    etiqueta,
    resumen: 'Cambiar la cantidad',
    acceso,
    controlador: controlador.cambiarCantidad,
    ejemplo: { cantidad: 3 },
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES, 404: NO_ESTA, 422: SIN_EXISTENCIA },
  },
  {
    metodo: 'delete',
    ruta: '/carrito/items/:idVariante',
    etiqueta,
    resumen: 'Quitar un producto',
    acceso,
    controlador: controlador.quitar,
    respuestas: { 200: CARRITO, 403: SOLO_CLIENTES, 404: 'El producto no está en el carrito (`NO_ENCONTRADO`)' },
  },
  {
    metodo: 'delete',
    ruta: '/carrito',
    etiqueta,
    resumen: 'Vaciar el carrito',
    acceso,
    controlador: controlador.vaciar,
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
    controlador: controlador.fusionar,
    respuestas: { 200: CARRITO },
  },
  {
    metodo: 'post',
    ruta: '/carrito/cupon',
    etiqueta,
    resumen: 'Aplicar un cupón',
    descripcion:
      'Un cupón por carrito: aplicar otro lo reemplaza. El descuento lo calcula la base y nunca deja el total por debajo de 0. Si después el carrito deja de cumplir (por ejemplo, baja del mínimo), el cupón queda con `problema` y sin descuento. El uso se cuenta al crear el pedido.',
    acceso: ['CLIENTE'],
    controlador: controlador.aplicarCupon,
    ejemplo: { codigo: 'NOVIEMBRE15' },
    respuestas: {
      200: CARRITO,
      404: 'El cupón no existe o no está activo (`CUPON_INVALIDO`)',
      422: 'No aplica, con el motivo: `CUPON_NO_VIGENTE`, `CUPON_VENCIDO`, `CUPON_AGOTADO`, `CUPON_LIMITE_CLIENTE`, `CUPON_MONTO_MINIMO`, `CUPON_SIN_PRODUCTOS` o `CARRITO_VACIO`',
    },
  },
  {
    metodo: 'delete',
    ruta: '/carrito/cupon',
    etiqueta,
    resumen: 'Quitar el cupón',
    acceso: ['CLIENTE'],
    controlador: controlador.quitarCupon,
    respuestas: { 200: CARRITO },
  },
];
