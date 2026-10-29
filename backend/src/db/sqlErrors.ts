import { AppError } from '../errors/AppError.js';

// Los SP lanzan errores de negocio con THROW 50xxx, 'CODIGO|mensaje'. Aquí se traducen a HTTP.
// Tabla completa en specs/001-modelo-datos-auth/contracts/sp-auth-usuarios.md.
const ESTADO_POR_CODIGO: Record<string, number> = {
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
  // THROW 50000 de un SP: falla pasajera (por ejemplo, candado ocupado); el cliente puede reintentar.
  ERROR_INTERNO: 503,
};

const PRIMER_ERROR_DE_NEGOCIO = 50000;

export interface ErrorSqlServer {
  number?: number;
  message?: string;
}

export function traducirErrorSql(err: ErrorSqlServer): AppError | undefined {
  if (err.number === undefined || err.number < PRIMER_ERROR_DE_NEGOCIO || !err.message) return undefined;
  const [codigo = '', ...resto] = err.message.split('|');
  const mensaje = resto.join('|') || codigo;
  return new AppError(codigo, ESTADO_POR_CODIGO[codigo] ?? 422, mensaje);
}
