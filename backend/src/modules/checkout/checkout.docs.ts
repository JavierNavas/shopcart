import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './checkout.controller.js';

const etiqueta = 'Checkout';
const acceso: Operacion['acceso'] = ['CLIENTE'];
const CHECKOUT =
  '`{ checkout: { idCheckout, estado, expiraEn, segundosRestantes, direccion, cupon, lineas, resumen: { subtotal, descuento, costoEnvio, total } } }`';
const NO_EXISTE = 'No existe o es de otro cliente (`NO_ENCONTRADO`)';

export const operaciones: Operacion[] = [
  {
    metodo: 'post',
    ruta: '/checkout',
    etiqueta,
    resumen: 'Iniciar el pago',
    descripcion:
      'Congela precios, descuento y envío, y **reserva la existencia por 15 minutos**. Un checkout activo por cliente: iniciar otro cancela el anterior. Si dos clientes van por la última unidad a la vez, solo uno la reserva; el otro recibe `EXISTENCIA_INSUFICIENTE`. Envío Q35, gratis desde Q250 (después del descuento).',
    acceso,
    controlador: controlador.iniciar,
    ejemplo: { idDireccion: 1 },
    respuestas: {
      201: CHECKOUT,
      404: 'La dirección no existe o es de otro cliente (`NO_ENCONTRADO`)',
      422: '`CARRITO_VACIO`, `CARRITO_CON_PROBLEMAS` (algo ya no se vende), `EXISTENCIA_INSUFICIENTE` o el problema del cupón (`CUPON_*`)',
      429: '`DEMASIADAS_RESERVAS`: el cliente acumuló 60 minutos reservados sin pagar en 6 horas; conserva su reserva vigente',
    },
  },
  {
    metodo: 'get',
    ruta: '/checkout/:id',
    etiqueta,
    resumen: 'Ver un checkout',
    descripcion: '`segundosRestantes` sirve para el temporizador de la reserva.',
    acceso,
    controlador: controlador.obtener,
    respuestas: { 200: CHECKOUT, 404: NO_EXISTE },
  },
  {
    metodo: 'delete',
    ruta: '/checkout/:id',
    etiqueta,
    resumen: 'Cancelar el checkout',
    descripcion:
      'Libera la reserva de inmediato. Volver al carrito no la cancela: `idCheckoutActivo` permite retomarla.',
    acceso,
    controlador: controlador.cancelar,
    respuestas: { 200: CHECKOUT, 404: NO_EXISTE, 409: 'Ya no está activo (`CHECKOUT_NO_ACTIVO`)' },
  },
  {
    metodo: 'post',
    ruta: '/checkout/:id/pagar',
    etiqueta,
    resumen: 'Pagar y crear el pedido',
    descripcion: [
      'Pasarela simulada: aprueba cualquier tarjeta salvo la terminada en `0000`.',
      'Pedido, detalle, salida de inventario (kardex), uso del cupón y pago se guardan **juntos o no se guarda nada**.',
      '**Idempotencia:** envíe un UUID nuevo en `Idempotency-Key` por cada intento. Repetir la misma petición (doble clic, reintento por red) devuelve el mismo pedido con `200` y la cabecera `Idempotent-Replayed: true`, sin otro cobro. La misma clave con otros datos responde `422 IDEMPOTENCIA_CONTENIDO_DISTINTO`. Un rechazo queda ligado a su clave: para reintentar use una clave nueva.',
    ].join('\n\n'),
    acceso,
    controlador: controlador.pagar,
    ejemplo: { totalEsperado: 155, tarjeta: { ultimosDigitos: '4242' } },
    respuestas: {
      201: '`{ pedido: { idPedido, numeroPedido, estado, direccion, lineas, resumen: { subtotal, descuento, costoEnvio, total, iva } } }`',
      200: 'Repetición de una clave ya pagada: el mismo pedido',
      402: 'Tarjeta rechazada (`PAGO_RECHAZADO`); la reserva sigue hasta vencer',
      404: NO_EXISTE,
      409: '`CHECKOUT_VENCIDO`, `CHECKOUT_NO_ACTIVO` (la reserva se liberó, por ejemplo al cambiar el carrito), `CHECKOUT_DESACTUALIZADO` (cambió una dirección o el contenido congelado), `TOTAL_DISTINTO` o `IDEMPOTENCIA_EN_PROCESO`',
      422: '`IDEMPOTENCIA_CONTENIDO_DISTINTO` o `CUPON_AGOTADO` (se revierte todo)',
    },
  },
];
