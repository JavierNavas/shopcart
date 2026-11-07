import { atributosComoObjeto, leerLista } from '../../db/json.js';
import * as repo from './carrito.repository.js';

interface LineaJson {
  IDVariante: number;
  SKU: string;
  NombreProducto: string;
  ImagenUrl: string | null;
  Atributos: { Atributo: string; Valor: string }[] | null;
  PrecioUnitario: number;
  Cantidad: number;
  ExistenciaDisponible: number;
  TotalLinea: number;
  Problema: 'NO_DISPONIBLE' | 'EXISTENCIA_INSUFICIENTE' | null;
}

// Los montos ya vienen calculados por la BD (DECIMAL(18,2)); aquí solo se cambia la forma.
function carrito(fila: repo.CarritoFila) {
  const lineas = leerLista<LineaJson>(fila.Lineas);
  return {
    tokenInvitado: fila.TokenInvitado?.toLowerCase() ?? null,
    lineas: lineas.map((l) => ({
      idVariante: l.IDVariante,
      sku: l.SKU,
      nombreProducto: l.NombreProducto,
      imagenUrl: l.ImagenUrl,
      atributos: atributosComoObjeto(l.Atributos),
      precioUnitario: l.PrecioUnitario,
      cantidad: l.Cantidad,
      totalLinea: l.TotalLinea,
      existenciaDisponible: l.ExistenciaDisponible,
      problema: l.Problema,
    })),
    idCheckoutActivo: fila.IDCheckoutActivo,
    segundosReserva: fila.SegundosReserva,
    // Un cupón que dejó de cumplir sigue aplicado, con su problema y sin descuento.
    cupon: fila.CodigoCupon ? { codigo: fila.CodigoCupon, problema: fila.ProblemaCupon } : null,
    resumen: {
      cantidadArticulos: fila.CantidadArticulos,
      subtotal: fila.Subtotal,
      descuento: fila.Descuento,
      total: fila.Total,
    },
  };
}

export const obtener = async (d: repo.Dueno) => carrito(await repo.obtener(d));
export const agregar = async (d: repo.Dueno, idVariante: number, cantidad: number) =>
  carrito(await repo.agregar(d, idVariante, cantidad));
export const cambiarCantidad = async (d: repo.Dueno, idVariante: number, cantidad: number) =>
  carrito(await repo.cambiarCantidad(d, idVariante, cantidad));
export const quitar = async (d: repo.Dueno, idVariante: number) => carrito(await repo.quitar(d, idVariante));
export const vaciar = async (d: repo.Dueno) => carrito(await repo.vaciar(d));
export const aplicarCupon = async (idUsuario: number, codigo: string) =>
  carrito(await repo.aplicarCupon(idUsuario, codigo));
export const quitarCupon = async (idUsuario: number) => carrito(await repo.quitarCupon(idUsuario));
export const fusionar = async (idUsuario: number, token: string) => carrito(await repo.fusionar(idUsuario, token));
