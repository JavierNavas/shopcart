import sql from 'mssql';
import { execSp, execSpFila, type Parametros } from '../../db/execSp.js';
import type { CuponActualizarBody, CuponBody } from './cupones.schemas.js';

// Una función por stored procedure de cupones (026_SP_Cupones.sql).

export interface CuponFila {
  IDCupon: number;
  VersionEdicion: number;
  Codigo: string;
  Descripcion: string | null;
  Tipo: 'PORCENTAJE' | 'MONTO';
  Valor: number;
  VigenteDesde: Date;
  VigenteHasta: Date;
  MontoMinimo: number;
  LimiteTotal: number | null;
  LimitePorCliente: number | null;
  UsosActuales: number;
  IDCategoria: number | null;
  NombreCategoria: string | null;
  Activo: boolean;
  Estado: 'VIGENTE' | 'PROGRAMADO' | 'VENCIDO' | 'AGOTADO' | 'INACTIVO';
  CreadoEn: Date;
}

const accion = (idAccion: number): Parametros => ({ IDUsuarioAccion: { type: sql.Int, value: idAccion } });
const cupon = (idCupon: number): Parametros => ({ IDCupon: { type: sql.Int, value: idCupon } });

const datos = (d: Omit<CuponBody, 'codigo'>): Parametros => ({
  Descripcion: { type: sql.NVarChar(250), value: d.descripcion ?? null },
  Tipo: { type: sql.VarChar(10), value: d.tipo },
  Valor: { type: sql.Decimal(18, 2), value: d.valor },
  VigenteDesde: { type: sql.DateTime2(3), value: d.vigenteDesde },
  VigenteHasta: { type: sql.DateTime2(3), value: d.vigenteHasta },
  MontoMinimo: { type: sql.Decimal(18, 2), value: d.montoMinimo },
  LimiteTotal: { type: sql.Int, value: d.limiteTotal ?? null },
  LimitePorCliente: { type: sql.Int, value: d.limitePorCliente ?? null },
  IDCategoria: { type: sql.Int, value: d.idCategoria ?? null },
});

export const crear = (idAccion: number, d: CuponBody) =>
  execSpFila<CuponFila>('dbo.SP_Cupones_Crear', {
    ...accion(idAccion),
    Codigo: { type: sql.VarChar(30), value: d.codigo },
    ...datos(d),
  });

export const actualizar = (idAccion: number, idCupon: number, d: CuponActualizarBody) =>
  execSpFila<CuponFila>('dbo.SP_Cupones_Actualizar', {
    ...accion(idAccion),
    ...cupon(idCupon),
    ...datos(d),
    Activo: { type: sql.Bit, value: d.activo },
    VersionEdicion: { type: sql.Int, value: d.versionEdicion },
  });

export const eliminar = (idAccion: number, idCupon: number) =>
  execSpFila<{ Accion: 'ELIMINADO' | 'DESACTIVADO' }>('dbo.SP_Cupones_Eliminar', {
    ...accion(idAccion),
    ...cupon(idCupon),
  });

export const obtener = (idAccion: number, idCupon: number) =>
  execSpFila<CuponFila>('dbo.SP_Cupones_Obtener', { ...accion(idAccion), ...cupon(idCupon) });

export const listar = (
  idAccion: number,
  f: {
    texto?: string;
    activo?: boolean;
    pagina: number;
    tamanoPagina: number;
    ordenarPor: string;
    direccion: string;
  },
) =>
  execSp<CuponFila & { TotalFilas: number }>('dbo.SP_Cupones_Listar', {
    ...accion(idAccion),
    Texto: { type: sql.NVarChar(100), value: f.texto ?? null },
    Activo: { type: sql.Bit, value: f.activo ?? null },
    Pagina: { type: sql.Int, value: f.pagina },
    TamanoPagina: { type: sql.Int, value: f.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: f.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: f.direccion },
  });
