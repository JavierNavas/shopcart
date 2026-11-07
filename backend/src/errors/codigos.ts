// Catálogo único de códigos de error del API y su estado HTTP. Los procedimientos los lanzan con
// THROW 50xxx, 'CODIGO|mensaje'; una prueba verifica que todo código de database/scripts esté aquí.
export const ESTADO_POR_CODIGO = {
  VALIDACION: 400,
  CREDENCIALES_INVALIDAS: 401,
  REFRESH_INVALIDO: 401,
  REFRESH_REUSADO: 401,
  PERMISO_DENEGADO: 403,
  NO_ENCONTRADO: 404,
  CUPON_INVALIDO: 404,
  CORREO_EN_USO: 409,
  CATEGORIA_DUPLICADA: 409,
  CATEGORIA_CON_PRODUCTOS: 409,
  CATEGORIA_CON_CUPONES: 409,
  SKU_DUPLICADO: 409,
  COMBINACION_DUPLICADA: 409,
  CUPON_DUPLICADO: 409,
  IDEMPOTENCIA_EN_PROCESO: 409,
  TRANSICION_INVALIDA: 409,
  CHECKOUT_NO_ACTIVO: 409,
  CHECKOUT_VENCIDO: 409,
  CHECKOUT_DESACTUALIZADO: 409,
  TOTAL_DISTINTO: 409,
  IDEMPOTENCIA_CONTENIDO_DISTINTO: 422,
  ULTIMO_ADMIN: 422,
  EXISTENCIA_INSUFICIENTE: 422,
  CARRITO_VACIO: 422,
  CUPON_NO_VIGENTE: 422,
  CUPON_VENCIDO: 422,
  CUPON_AGOTADO: 422,
  CUPON_LIMITE_CLIENTE: 422,
  CUPON_MONTO_MINIMO: 422,
  CUPON_SIN_PRODUCTOS: 422,
  CARRITO_CON_PROBLEMAS: 422,
  PAGO_RECHAZADO: 402,
  PEDIDO_NO_DEVOLVIBLE: 422,
  DEVOLUCION_EXCEDIDA: 422,
  CUENTA_BLOQUEADA: 423,
  DEMASIADAS_RESERVAS: 429,
  EDICION_DESACTUALIZADA: 409,
  // THROW 50000 de un SP: falla pasajera (por ejemplo, candado ocupado); el cliente puede reintentar.
  ERROR_INTERNO: 503,
} as const satisfies Record<string, number>;

/**
 * Defensas de la propia base (triggers): el API nunca debería dispararlas. Si pasa, es un error del servidor:
 * se responde 500 genérico y el log guarda el número y el mensaje reales.
 */
export const DEFENSAS_DE_LA_BASE: readonly string[] = ['MOVIMIENTO_INVALIDO', 'BITACORA_INMUTABLE'];

/** Códigos que llegan desde la base de datos. */
export type CodigoBase = keyof typeof ESTADO_POR_CODIGO;

/** Códigos que arma el propio API (sesión, límites y cuerpo de la petición). */
export type CodigoApi =
  'TOKEN_INVALIDO' | 'TOKEN_EXPIRADO' | 'DEMASIADOS_INTENTOS' | 'CUERPO_DEMASIADO_GRANDE' | 'SOLICITUD_INVALIDA';

/** Todo código que puede recibir el frontend en `error.code`. */
export type CodigoError = CodigoBase | CodigoApi;

export const esCodigoBase = (codigo: string): codigo is CodigoBase => Object.hasOwn(ESTADO_POR_CODIGO, codigo);
