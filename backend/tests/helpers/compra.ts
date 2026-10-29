import { randomUUID } from 'node:crypto';
import sql from 'mssql';
import { ejecutarSp } from './db.js';
import { crearUsuarioDirecto, sufijo } from './datos.js';
import { crearDireccion, crearVariante, insertar } from './escenario.js';

// Compra completa por los mismos SP que usa el API (carrito → checkout → pago), así el pedido queda con
// su kardex, su uso de cupón y su historial reales.

const entero = (value: number | null) => ({ type: sql.Int, value });

export interface Compra {
  idUsuario: number;
  idPedido: number;
  idCupon: number | null;
  lineas: { idPedidoDetalle: number; idVariante: number; cantidad: number; totalLinea: number }[];
}

export async function comprar(
  app: sql.ConnectionPool,
  admin: sql.ConnectionPool,
  opciones: { lineas?: { precio: number; cantidad: number }[]; descuentoMonto?: number } = {},
): Promise<Compra> {
  const { idUsuario } = await crearUsuarioDirecto(admin);
  for (const l of opciones.lineas ?? [{ precio: 100, cantidad: 2 }]) {
    const { idVariante } = await crearVariante(admin, { Precio: l.precio });
    await ejecutarSp(app, 'dbo.SP_Carrito_AgregarItem', {
      IDUsuario: entero(idUsuario),
      TokenInvitado: { type: sql.UniqueIdentifier, value: null },
      IDVariante: entero(idVariante),
      Cantidad: entero(l.cantidad),
    });
  }

  let idCupon: number | null = null;
  if (opciones.descuentoMonto) {
    const codigo = `PD-${sufijo().toUpperCase()}`;
    idCupon = await insertar(admin, 'Cupones', {
      Codigo: codigo,
      Tipo: 'MONTO',
      Valor: opciones.descuentoMonto,
      VigenteDesde: new Date(Date.now() - 3_600_000),
      VigenteHasta: new Date(Date.now() + 86_400_000),
    });
    await ejecutarSp(app, 'dbo.SP_Carrito_AplicarCupon', {
      IDUsuario: entero(idUsuario),
      Codigo: { type: sql.VarChar(30), value: codigo },
    });
  }

  const idDireccion = await crearDireccion(admin, idUsuario);
  const { recordset: checkout } = await ejecutarSp<{ IDCheckout: number; Total: number }>(
    app,
    'dbo.SP_Checkout_Iniciar',
    {
      IDUsuario: entero(idUsuario),
      IDDireccion: entero(idDireccion),
    },
  );
  const { IDCheckout, Total } = checkout[0] ?? { IDCheckout: 0, Total: 0 };
  const { recordset: pedido } = await ejecutarSp<{ IDPedido: number; Lineas: string }>(
    app,
    'dbo.SP_Pedidos_CrearPedido',
    {
      IDUsuario: entero(idUsuario),
      IDCheckout: entero(IDCheckout),
      Clave: { type: sql.UniqueIdentifier, value: randomUUID() },
      TotalEsperado: { type: sql.Decimal(18, 2), value: Total },
      UltimosDigitos: { type: sql.Char(4), value: '4242' },
    },
  );
  const fila = pedido[0];
  if (!fila) throw new Error('La compra no devolvió el pedido');
  const lineas = (
    JSON.parse(fila.Lineas) as { IDPedidoDetalle: number; IDVariante: number; Cantidad: number; TotalLinea: number }[]
  ).map((l) => ({
    idPedidoDetalle: l.IDPedidoDetalle,
    idVariante: l.IDVariante,
    cantidad: l.Cantidad,
    totalLinea: l.TotalLinea,
  }));
  return { idUsuario, idPedido: fila.IDPedido, idCupon, lineas };
}
