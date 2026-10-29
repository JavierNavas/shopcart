import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './reportes.controller.js';

const etiqueta = 'Reportes';
const acceso: Operacion['acceso'] = ['ADMIN'];
const PERIODO =
  'Cuenta como venta todo pedido desde Pagado en adelante, sin cancelados; lo devuelto se resta en la fecha del pedido. `desde` y `hasta` son días de Guatemala (UTC−6), ambos incluidos; sin fechas son los últimos 30 días. Máximo 10 años.';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/admin/reportes/resumen',
    etiqueta,
    resumen: 'Indicadores del periodo',
    descripcion: `${PERIODO}\n\nLos carritos abandonados son los activos con productos cuya última actividad cae en el periodo y pasó hace más de \`HorasCarritoAbandonado\` horas.`,
    acceso,
    controlador: controlador.resumen,
    respuestas: {
      200: '`{ desde, hasta, pedidos, ventasBrutas, devoluciones, ventasNetas, ticketPromedio, unidadesVendidas, pedidosCancelados, carritosAbandonados }`',
    },
  },
  {
    metodo: 'get',
    ruta: '/admin/reportes/ventas',
    etiqueta,
    resumen: 'Ventas por día, semana o mes',
    descripcion: `${PERIODO}\n\nSe devuelven todos los periodos, también los que no tienen ventas (en cero). La semana empieza el lunes; \`periodo\` es su primer día.`,
    acceso,
    controlador: controlador.ventas,
    respuestas: {
      200: '`{ agrupacion, items: [{ periodo, pedidos, ventasBrutas, devoluciones, ventasNetas, ticketPromedio }] }`',
    },
  },
  {
    metodo: 'get',
    ruta: '/admin/reportes/ventas-por-categoria',
    etiqueta,
    resumen: 'Ventas por categoría',
    descripcion: `${PERIODO}\n\nVentas netas de los productos (sin envío) y su porcentaje del total.`,
    acceso,
    controlador: controlador.ventasPorCategoria,
    respuestas: { 200: '`{ items: [{ idCategoria, categoria, pedidos, unidades, ventas, porcentaje }] }`' },
  },
  {
    metodo: 'get',
    ruta: '/admin/reportes/top-productos',
    etiqueta,
    resumen: 'Productos más vendidos',
    descripcion: `${PERIODO}\n\nOrdenados por unidades netas (vendidas menos devueltas). \`limite\` de 1 a 50, por defecto 10.`,
    acceso,
    controlador: controlador.topProductos,
    respuestas: { 200: '`{ items: [{ idProducto, producto, categoria, pedidos, unidades, ventas }] }`' },
  },
  {
    metodo: 'get',
    ruta: '/admin/reportes/carritos-abandonados',
    etiqueta,
    resumen: 'Carritos abandonados',
    descripcion:
      'Carritos activos con productos sin actividad desde hace `horas` (por defecto el parámetro `HorasCarritoAbandonado`, 24), de clientes e invitados (`cliente: null`). `desde`/`hasta` opcionales filtran por el día de la última actividad.',
    acceso,
    controlador: controlador.carritosAbandonados,
    respuestas: {
      200: '`{ items: [{ idCarrito, cliente, ultimaActividadEn, horasSinActividad, cantidadArticulos, subtotal }], page, pageSize, total }`',
    },
  },
];
