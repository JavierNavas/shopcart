import { leerLista, leerObjeto } from '../../db/json.js';
import { direccion } from '../direcciones/direcciones.service.js';
import type { DireccionFila } from '../direcciones/direcciones.repository.js';
import { pedido } from '../pedidos/pedidos.service.js';
import * as repo from './checkout.repository.js';
import type { PagarBody } from './checkout.schemas.js';

interface LineaCheckoutJson {
  IDVariante: number;
  SKU: string;
  NombreProducto: string;
  Cantidad: number;
  PrecioUnitario: number;
  DescuentoLinea: number;
  TotalLinea: number;
}

const linea = (l: LineaCheckoutJson) => ({
  idVariante: l.IDVariante,
  sku: l.SKU,
  nombreProducto: l.NombreProducto,
  cantidad: l.Cantidad,
  precioUnitario: l.PrecioUnitario,
  descuentoLinea: l.DescuentoLinea,
  totalLinea: l.TotalLinea,
});

// Los montos ya vienen calculados y congelados por la BD; aquí solo se cambia la forma.
function checkout(f: repo.CheckoutFila) {
  return {
    idCheckout: f.IDCheckout,
    estado: f.Estado,
    expiraEn: f.ExpiraEn,
    segundosRestantes: f.SegundosRestantes,
    direccion: direccion(leerObjeto<DireccionFila>(f.Direccion)),
    cupon: f.CodigoCupon,
    lineas: leerLista<LineaCheckoutJson>(f.Lineas).map(linea),
    resumen: { subtotal: f.Subtotal, descuento: f.Descuento, costoEnvio: f.CostoEnvio, total: f.Total },
  };
}

export const iniciar = async (idUsuario: number, idDireccion: number) =>
  checkout(await repo.iniciar(idUsuario, idDireccion));
export const obtener = async (idUsuario: number, idCheckout: number) =>
  checkout(await repo.obtener(idUsuario, idCheckout));
export const cancelar = async (idUsuario: number, idCheckout: number) =>
  checkout(await repo.cancelar(idUsuario, idCheckout));

export async function pagar(idUsuario: number, idCheckout: number, clave: string, datos: PagarBody) {
  const fila = await repo.pagar(idUsuario, idCheckout, clave, datos.totalEsperado, datos.tarjeta.ultimosDigitos);
  return { pedido: pedido(fila), repetido: fila.Repetido };
}
