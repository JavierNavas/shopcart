import sql from 'mssql';
import { execSpFila, execSpUno, type Parametros } from '../../db/execSp.js';

// Una función por stored procedure del checkout (028_SP_Checkout.sql) y del pago (029_SP_Pedidos.sql).

/** Fila de FU_Checkout_Resumen: dirección y líneas vienen como JSON. */
export interface CheckoutFila {
  IDCheckout: number;
  Estado: 'Activo' | 'Pagado' | 'Vencido' | 'Cancelado';
  Subtotal: number;
  Descuento: number;
  CostoEnvio: number;
  Total: number;
  CodigoCupon: string | null;
  ExpiraEn: Date;
  SegundosRestantes: number;
  Direccion: string;
  Lineas: string;
}

/** Fila de FU_Pedidos_Resumen más la marca de repetición de la clave de idempotencia. */
export interface PedidoFila {
  IDPedido: number;
  NumeroPedido: string;
  Estado: string;
  Subtotal: number;
  Descuento: number;
  CostoEnvio: number;
  Total: number;
  IVA: number;
  CodigoCupon: string | null;
  CreadoEn: Date;
  Direccion: string;
  Lineas: string;
  Repetido: boolean;
}

const checkout = (idUsuario: number, idCheckout: number): Parametros => ({
  IDUsuario: { type: sql.Int, value: idUsuario },
  IDCheckout: { type: sql.Int, value: idCheckout },
});

export const iniciar = (idUsuario: number, idDireccion: number) =>
  execSpFila<CheckoutFila>('dbo.SP_Checkout_Iniciar', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    IDDireccion: { type: sql.Int, value: idDireccion },
  });

export const obtener = (idUsuario: number, idCheckout: number) =>
  execSpFila<CheckoutFila>('dbo.SP_Checkout_Obtener', checkout(idUsuario, idCheckout));

export const cancelar = (idUsuario: number, idCheckout: number) =>
  execSpFila<CheckoutFila>('dbo.SP_Checkout_Cancelar', checkout(idUsuario, idCheckout));

export const pagar = (idUsuario: number, idCheckout: number, clave: string, totalEsperado: number, ultimosDigitos: string) =>
  execSpFila<PedidoFila>('dbo.SP_Pedidos_CrearPedido', {
    ...checkout(idUsuario, idCheckout),
    Clave: { type: sql.UniqueIdentifier, value: clave },
    TotalEsperado: { type: sql.Decimal(18, 2), value: totalEsperado },
    UltimosDigitos: { type: sql.Char(4), value: ultimosDigitos },
  });

export const liberarReservasVencidas = async () =>
  (await execSpUno<{ Liberados: number }>('dbo.SP_Checkout_LiberarReservasVencidas'))?.Liberados ?? 0;
