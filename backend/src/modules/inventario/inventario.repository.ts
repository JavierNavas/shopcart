import sql from 'mssql';
import { execSp, execSpFila } from '../../db/execSp.js';

// Una función por stored procedure de inventario (023_SP_Inventario.sql).

export interface ExistenciaFila {
  IDVariante: number;
  IDProducto?: number;
  SKU: string;
  NombreProducto?: string;
  ExistenciaFisica: number;
  ExistenciaReservada: number;
  ExistenciaDisponible: number;
  Activa?: boolean;
  ProductoActivo?: boolean;
}

export interface KardexFila {
  IDKardex: number;
  Fecha: Date;
  CodigoTipo: string;
  NombreTipo: string;
  Cantidad: number;
  ExistenciaAnterior: number;
  ExistenciaResultante: number;
  Motivo: string | null;
  IDUsuario: number | null;
  CorreoUsuario: string | null;
  IDPedido: number | null;
  IDDevolucion: number | null;
  TotalFilas: number;
}

const movimiento =
  (sp: 'dbo.SP_Inventario_RegistrarEntrada' | 'dbo.SP_Inventario_AjustarExistencia') =>
  (idAccion: number, idVariante: number, cantidad: number, motivo: string | null) =>
    execSpFila<ExistenciaFila>(sp, {
      IDUsuarioAccion: { type: sql.Int, value: idAccion },
      IDVariante: { type: sql.Int, value: idVariante },
      Cantidad: { type: sql.Int, value: cantidad },
      Motivo: { type: sql.NVarChar(250), value: motivo },
    });

export const registrarEntrada = movimiento('dbo.SP_Inventario_RegistrarEntrada');
export const ajustarExistencia = movimiento('dbo.SP_Inventario_AjustarExistencia');

export const listarKardex = (idAccion: number, idVariante: number, pagina: number, tamanoPagina: number) =>
  execSp<KardexFila>('dbo.SP_Inventario_ListarKardex', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    IDVariante: { type: sql.Int, value: idVariante },
    Pagina: { type: sql.Int, value: pagina },
    TamanoPagina: { type: sql.Int, value: tamanoPagina },
  });

export const listarExistencias = (
  idAccion: number,
  filtros: {
    busqueda?: string;
    soloAgotados: boolean;
    idVariante?: number;
    pagina: number;
    tamanoPagina: number;
    ordenarPor: string;
    direccion: string;
  },
) =>
  execSp<ExistenciaFila & { TotalFilas: number }>('dbo.SP_Inventario_ListarExistencias', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    Busqueda: { type: sql.NVarChar(100), value: filtros.busqueda ?? null },
    SoloAgotados: { type: sql.Bit, value: filtros.soloAgotados },
    IDVariante: { type: sql.Int, value: filtros.idVariante ?? null },
    Pagina: { type: sql.Int, value: filtros.pagina },
    TamanoPagina: { type: sql.Int, value: filtros.tamanoPagina },
    OrdenarPor: { type: sql.VarChar(20), value: filtros.ordenarPor },
    Direccion: { type: sql.VarChar(4), value: filtros.direccion },
  });

export const verificarKardex = (idAccion: number) =>
  execSp<{ IDVariante: number; SKU: string; ExistenciaFisica: number; SumaKardex: number }>(
    'dbo.SP_Inventario_VerificarKardex',
    { IDUsuarioAccion: { type: sql.Int, value: idAccion } },
  );
