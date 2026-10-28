import { direccion } from '../direcciones/direcciones.service.js';
import type { DireccionFila } from '../direcciones/direcciones.repository.js';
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
interface LineaPedidoJson extends LineaCheckoutJson {
  IDPedidoDetalle: number;
  DescripcionVariante: string;
  CantidadDevuelta: number;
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
    direccion: direccion(JSON.parse(f.Direccion) as DireccionFila),
    cupon: f.CodigoCupon,
    lineas: (JSON.parse(f.Lineas) as LineaCheckoutJson[]).map(linea),
    resumen: { subtotal: f.Subtotal, descuento: f.Descuento, costoEnvio: f.CostoEnvio, total: f.Total },
  };
}

function pedido(f: repo.PedidoFila) {
  return {
    idPedido: f.IDPedido,
    numeroPedido: f.NumeroPedido,
    estado: f.Estado,
    creadoEn: f.CreadoEn,
    cupon: f.CodigoCupon,
    direccion: direccion(JSON.parse(f.Direccion) as DireccionFila),
    lineas: (JSON.parse(f.Lineas) as LineaPedidoJson[]).map((l) => ({
      idPedidoDetalle: l.IDPedidoDetalle,
      ...linea(l),
      descripcionVariante: l.DescripcionVariante,
      cantidadDevuelta: l.CantidadDevuelta,
    })),
    resumen: { subtotal: f.Subtotal, descuento: f.Descuento, costoEnvio: f.CostoEnvio, total: f.Total, iva: f.IVA },
  };
}

export const iniciar = async (idUsuario: number, idDireccion: number) => checkout(await repo.iniciar(idUsuario, idDireccion));
export const obtener = async (idUsuario: number, idCheckout: number) => checkout(await repo.obtener(idUsuario, idCheckout));
export const cancelar = async (idUsuario: number, idCheckout: number) => checkout(await repo.cancelar(idUsuario, idCheckout));

export async function pagar(idUsuario: number, idCheckout: number, clave: string, datos: PagarBody) {
  const fila = await repo.pagar(idUsuario, idCheckout, clave, datos.totalEsperado, datos.tarjeta.ultimosDigitos);
  return { pedido: pedido(fila), repetido: fila.Repetido };
}
