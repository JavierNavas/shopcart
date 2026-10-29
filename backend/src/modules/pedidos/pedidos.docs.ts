import type { Operacion } from '../../docs/openapi.js';
import { idParams } from '../../http/esquemas.js';
import { cambiarEstadoBody, devolucionBody, pedidosQuery } from './pedidos.schemas.js';

const etiqueta = 'Pedidos';
const PEDIDO =
  '`{ pedido: { idPedido, numeroPedido, estado, cliente, direccion, lineas, resumen, historial: [{ estadoAnterior, estadoNuevo, usuario, comentario, fecha }], devoluciones } }`';
const NO_EXISTE = 'No existe o es de otro cliente (`NO_ENCONTRADO`)';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/pedidos',
    etiqueta,
    resumen: 'Listar pedidos',
    descripcion:
      'Un cliente ve solo los suyos (el filtro `idCliente` no le sirve para ver los de otro). Operador y administrador ven todos y filtran por estado, cliente y fechas (`desde` incluida, `hasta` excluida).',
    acceso: 'sesion',
    query: pedidosQuery,
    respuestas: {
      200: '`{ items: [{ idPedido, numeroPedido, estado, total, cantidadArticulos, creadoEn, cliente }], page, pageSize, total }`',
    },
  },
  {
    metodo: 'get',
    ruta: '/pedidos/:id',
    etiqueta,
    resumen: 'Detalle con historial',
    descripcion: 'Cada cambio de estado trae quién lo hizo (`usuario: null` = el sistema), cuándo y el comentario.',
    acceso: 'sesion',
    params: idParams,
    respuestas: { 200: PEDIDO, 404: NO_EXISTE },
  },
  {
    metodo: 'post',
    ruta: '/pedidos/:id/estado',
    etiqueta,
    resumen: 'Cambiar el estado',
    descripcion: [
      'Transiciones permitidas: Pagado → EnPreparacion → Despachado → Entregado; Cancelado desde PendientePago, Pagado (cliente, operador, admin) o EnPreparacion (operador, admin). Desde Despachado nadie cancela.',
      'Cancelar devuelve la existencia al inventario (kardex `CANCELACION`) y libera el uso del cupón. Las devoluciones van por su propia ruta.',
    ].join('\n\n'),
    acceso: 'sesion',
    params: idParams,
    body: cambiarEstadoBody,
    ejemplo: { estado: 'EnPreparacion', comentario: 'Armando el paquete' },
    respuestas: {
      200: PEDIDO,
      403: 'Su rol no puede hacer ese cambio (`PERMISO_DENEGADO`)',
      404: NO_EXISTE,
      409: 'Transición no permitida (`TRANSICION_INVALIDA`)',
    },
  },
  {
    metodo: 'post',
    ruta: '/pedidos/:id/devoluciones',
    etiqueta,
    resumen: 'Registrar una devolución',
    descripcion:
      'Total o parcial por línea, desde Entregado o DevueltoParcial. Devuelve la existencia (kardex `DEVOLUCION`) y calcula el reintegro de cada línea con su parte del descuento; el envío no se reintegra. El pedido pasa a DevueltoParcial, o a Devuelto cuando ya no queda nada por devolver.',
    acceso: ['OPERADOR', 'ADMIN'],
    params: idParams,
    body: devolucionBody,
    ejemplo: { motivo: 'Talla incorrecta', lineas: [{ idPedidoDetalle: 1, cantidad: 1 }] },
    respuestas: {
      201: PEDIDO,
      404: 'El pedido o una línea no existe (`NO_ENCONTRADO`)',
      422: 'Pedido no entregado (`PEDIDO_NO_DEVOLVIBLE`) o más unidades de las que quedan (`DEVOLUCION_EXCEDIDA`)',
    },
  },
];
