import sql from 'mssql';
import { crearUsuarioDirecto, sufijo } from './datos.js';

// Inserciones directas con la conexión admin para preparar escenarios y para probar que los
// constraints de la base de datos rechazan datos inválidos aunque se salte la aplicación.
// Se usa SCOPE_IDENTITY() en lugar de OUTPUT porque OUTPUT sin INTO no se permite en tablas con triggers.

export type Valores = Record<string, unknown>;

export async function insertar(admin: sql.ConnectionPool, tabla: string, valores: Valores): Promise<number> {
  const request = admin.request();
  const columnas = Object.keys(valores);
  columnas.forEach((columna, i) => request.input(`p${i}`, valores[columna]));
  const lista = columnas.map((c) => `[${c}]`).join(', ');
  const parametros = columnas.map((_, i) => `@p${i}`).join(', ');
  const resultado = await request.query<{ ID: number | null }>(
    `INSERT INTO dbo.[${tabla}] (${lista}) VALUES (${parametros});
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS ID;`,
  );
  return resultado.recordset[0]?.ID ?? 0;
}

export async function actualizar(
  admin: sql.ConnectionPool,
  tabla: string,
  columnaId: string,
  id: number,
  valores: Valores,
): Promise<void> {
  const request = admin.request().input('id', id);
  const asignaciones = Object.keys(valores).map((columna, i) => {
    request.input(`p${i}`, valores[columna]);
    return `[${columna}] = @p${i}`;
  });
  await request.query(`UPDATE dbo.[${tabla}] SET ${asignaciones.join(', ')} WHERE [${columnaId}] = @id;`);
}

/** Lo que el formulario habría leído antes de guardar. */
export async function versionEdicion(
  admin: sql.ConnectionPool,
  tabla: 'Categorias' | 'Productos' | 'Variantes' | 'Cupones',
  columnaId: string,
  id: number,
): Promise<number> {
  const { recordset } = await admin
    .request()
    .input('id', id)
    .query<{ VersionEdicion: number }>(`SELECT VersionEdicion FROM dbo.[${tabla}] WHERE [${columnaId}] = @id;`);
  const fila = recordset[0];
  if (!fila) throw new Error(`No existe ${id} en ${tabla}`);
  return fila.VersionEdicion;
}

export async function idCatalogo(
  admin: sql.ConnectionPool,
  tabla: 'Roles' | 'EstadosPedido' | 'TiposMovimiento',
  codigo: string,
): Promise<number> {
  const columnaId = { Roles: 'IDRol', EstadosPedido: 'IDEstadoPedido', TiposMovimiento: 'IDTipoMovimiento' }[tabla];
  const { recordset } = await admin
    .request()
    .input('Codigo', sql.VarChar(20), codigo)
    .query<{ ID: number }>(`SELECT [${columnaId}] AS ID FROM dbo.[${tabla}] WHERE Codigo = @Codigo;`);
  const fila = recordset[0];
  if (!fila) throw new Error(`No existe ${codigo} en ${tabla}`);
  return fila.ID;
}

export async function crearVariante(
  admin: sql.ConnectionPool,
  valores: Valores = {},
): Promise<{ idCategoria: number; idProducto: number; idVariante: number; sku: string }> {
  const s = sufijo();
  const idCategoria = await insertar(admin, 'Categorias', { Nombre: `Categoría ${s}` });
  const idProducto = await insertar(admin, 'Productos', { IDCategoria: idCategoria, Nombre: `Producto ${s}` });
  const sku = `SKU-${s.toUpperCase()}`;
  const idVariante = await insertar(admin, 'Variantes', {
    IDProducto: idProducto,
    SKU: sku,
    Precio: 100,
    ExistenciaFisica: 10,
    ...valores,
  });
  return { idCategoria, idProducto, idVariante, sku };
}

export async function crearDireccion(admin: sql.ConnectionPool, idUsuario: number): Promise<number> {
  return insertar(admin, 'Direcciones', {
    IDUsuario: idUsuario,
    NombreRecibe: 'Ana Pérez',
    Linea1: '6a avenida 1-23',
    Zona: 10,
    Municipio: 'Guatemala',
    Departamento: 'Guatemala',
    Telefono: '55551234',
  });
}

export interface EscenarioPedido {
  idUsuario: number;
  idVariante: number;
  idCategoria: number;
  idDireccion: number;
  idCarrito: number;
  idCheckout: number;
  idPedido: number;
  idPedidoDetalle: number;
}

/** Cliente con carrito, checkout y pedido PendientePago de 1 unidad a Q100 + Q35 de envío. */
export async function crearPedido(admin: sql.ConnectionPool): Promise<EscenarioPedido> {
  const { idUsuario } = await crearUsuarioDirecto(admin);
  const { idVariante, idCategoria, sku } = await crearVariante(admin);
  const idDireccion = await crearDireccion(admin, idUsuario);
  const idCarrito = await insertar(admin, 'Carritos', { IDUsuario: idUsuario });
  const idCheckout = await insertar(admin, 'Checkouts', {
    IDUsuario: idUsuario,
    IDCarrito: idCarrito,
    IDDireccion: idDireccion,
    Subtotal: 100,
    Descuento: 0,
    CostoEnvio: 35,
    Total: 135,
    ExpiraEn: new Date(Date.now() + 15 * 60_000),
  });
  const idPedido = await insertar(admin, 'Pedidos', {
    IDUsuario: idUsuario,
    IDCheckout: idCheckout,
    IDEstadoPedido: await idCatalogo(admin, 'EstadosPedido', 'PendientePago'),
    IDDireccion: idDireccion,
    EntregaNombre: 'Ana Pérez',
    EntregaLinea1: '6a avenida 1-23',
    EntregaMunicipio: 'Guatemala',
    EntregaDepartamento: 'Guatemala',
    EntregaTelefono: '55551234',
    Subtotal: 100,
    Descuento: 0,
    CostoEnvio: 35,
    Total: 135,
    IVA: 14.46,
  });
  const idPedidoDetalle = await insertar(admin, 'PedidoDetalle', {
    IDPedido: idPedido,
    IDVariante: idVariante,
    IDCategoria: idCategoria,
    SKU: sku,
    NombreProducto: 'Producto',
    DescripcionVariante: 'Única',
    PrecioUnitario: 100,
    Cantidad: 1,
    DescuentoLinea: 0,
    TotalLinea: 100,
  });
  return { idUsuario, idVariante, idCategoria, idDireccion, idCarrito, idCheckout, idPedido, idPedidoDetalle };
}
