import sql from 'mssql';
import { execSpFila, type Parametros } from '../../db/execSp.js';

// Una función por stored procedure del carrito (025_SP_Carrito.sql).

/** Dueño del carrito: el cliente de la sesión o, si no hay sesión, el token del invitado. */
export interface Dueno {
  idUsuario?: number;
  token?: string;
}

/** Fila de FU_Carrito_Resumen: las líneas vienen como JSON. */
export interface CarritoFila {
  TokenInvitado: string | null;
  CantidadArticulos: number;
  Subtotal: number;
  Descuento: number;
  Total: number;
  CodigoCupon: string | null;
  ProblemaCupon: string | null;
  IDCheckoutActivo: number | null;
  SegundosReserva: number | null;
  Lineas: string | null;
}

const dueno = ({ idUsuario, token }: Dueno): Parametros => ({
  IDUsuario: { type: sql.Int, value: idUsuario ?? null },
  TokenInvitado: { type: sql.UniqueIdentifier, value: idUsuario === undefined ? (token ?? null) : null },
});
const variante = (idVariante: number): Parametros => ({ IDVariante: { type: sql.Int, value: idVariante } });
const cantidad = (valor: number): Parametros => ({ Cantidad: { type: sql.Int, value: valor } });

export const obtener = (d: Dueno) => execSpFila<CarritoFila>('dbo.SP_Carrito_Obtener', dueno(d));

export const agregar = (d: Dueno, idVariante: number, unidades: number) =>
  execSpFila<CarritoFila>('dbo.SP_Carrito_AgregarItem', {
    ...dueno(d),
    ...variante(idVariante),
    ...cantidad(unidades),
  });

export const cambiarCantidad = (d: Dueno, idVariante: number, unidades: number) =>
  execSpFila<CarritoFila>('dbo.SP_Carrito_CambiarCantidad', {
    ...dueno(d),
    ...variante(idVariante),
    ...cantidad(unidades),
  });

export const quitar = (d: Dueno, idVariante: number) =>
  execSpFila<CarritoFila>('dbo.SP_Carrito_QuitarItem', { ...dueno(d), ...variante(idVariante) });

export const vaciar = (d: Dueno) => execSpFila<CarritoFila>('dbo.SP_Carrito_Vaciar', dueno(d));

export const aplicarCupon = (idUsuario: number, codigo: string) =>
  execSpFila<CarritoFila>('dbo.SP_Carrito_AplicarCupon', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    Codigo: { type: sql.VarChar(30), value: codigo },
  });

export const quitarCupon = (idUsuario: number) =>
  execSpFila<CarritoFila>('dbo.SP_Carrito_QuitarCupon', { IDUsuario: { type: sql.Int, value: idUsuario } });

export const fusionar = (idUsuario: number, token: string) =>
  execSpFila<CarritoFila>('dbo.SP_Carrito_Fusionar', {
    IDUsuario: { type: sql.Int, value: idUsuario },
    TokenInvitado: { type: sql.UniqueIdentifier, value: token },
  });
