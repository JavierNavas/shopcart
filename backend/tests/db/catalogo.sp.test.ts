import { beforeAll, describe, expect, it } from 'vitest';
import sql from 'mssql';
import { conexionAdmin, conexionApp, ejecutarSp, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { crearPedido, insertar, versionEdicion } from '../helpers/escenario.js';

// RF-02: catálogo con variantes, búsqueda y bitácora de cambios (RF-09).

let app: sql.ConnectionPool;
let admin: sql.ConnectionPool;
let idAdmin: number;

beforeAll(async () => {
  [app, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  ({ idUsuario: idAdmin } = await crearUsuarioDirecto(admin, { rol: 'ADMIN' }));
});

interface VarianteEntrada {
  sku: string;
  precio: number;
  existenciaInicial?: number;
  atributos?: Record<string, string>;
}

interface VarianteJson {
  IDVariante: number;
  SKU: string;
  Precio: number;
  Activa: boolean;
  ExistenciaFisica: number;
  ExistenciaDisponible: number;
  Atributos?: { Atributo: string; Valor: string }[];
}

interface Detalle {
  IDProducto: number;
  IDCategoria: number;
  Nombre: string;
  Activo: boolean;
  Imagenes: string | null;
  Variantes: string | null;
}

const variantes = (fila: Detalle | undefined): VarianteJson[] => JSON.parse(fila?.Variantes ?? '[]');
const skuUnico = () => `T-${sufijo().toUpperCase()}`;
const texto = (valor: string | null) => ({ type: sql.NVarChar(sql.MAX), value: valor });

function crearCategoria(nombre = `Cat ${sufijo()}`, idAccion = idAdmin) {
  return ejecutarSp<{ IDCategoria: number; Nombre: string; Activa: boolean }>(app, 'dbo.SP_Catalogo_CrearCategoria', {
    IDUsuarioAccion: { type: sql.Int, value: idAccion },
    Nombre: { type: sql.NVarChar(100), value: nombre },
    Descripcion: { type: sql.NVarChar(500), value: null },
  });
}

async function nuevaCategoria(): Promise<number> {
  return (await crearCategoria()).recordset[0]?.IDCategoria ?? 0;
}

function crearProducto(
  idCategoria: number,
  lista: VarianteEntrada[] | string,
  opciones: { nombre?: string; descripcion?: string; imagenes?: string[]; idAccion?: number } = {},
) {
  return ejecutarSp<Detalle>(app, 'dbo.SP_Catalogo_CrearProducto', {
    IDUsuarioAccion: { type: sql.Int, value: opciones.idAccion ?? idAdmin },
    IDCategoria: { type: sql.Int, value: idCategoria },
    Nombre: { type: sql.NVarChar(150), value: opciones.nombre ?? `Producto ${sufijo()}` },
    Descripcion: { type: sql.NVarChar(2000), value: opciones.descripcion ?? null },
    Imagenes: texto(opciones.imagenes ? JSON.stringify(opciones.imagenes) : null),
    Variantes: texto(typeof lista === 'string' ? lista : JSON.stringify(lista)),
  });
}

async function actualizarVariante(idVariante: number, precio: number, activa = true) {
  return ejecutarSp<Detalle>(app, 'dbo.SP_Catalogo_ActualizarVariante', {
    IDUsuarioAccion: { type: sql.Int, value: idAdmin },
    IDVariante: { type: sql.Int, value: idVariante },
    Precio: { type: sql.Decimal(18, 2), value: precio },
    Activa: { type: sql.Bit, value: activa },
    VersionEdicion: { type: sql.Int, value: await versionEdicion(admin, 'Variantes', 'IDVariante', idVariante) },
  });
}

function eliminarProducto(idProducto: number) {
  return ejecutarSp<{ Accion: string }>(app, 'dbo.SP_Catalogo_EliminarProducto', {
    IDUsuarioAccion: { type: sql.Int, value: idAdmin },
    IDProducto: { type: sql.Int, value: idProducto },
  });
}

async function desactivarProducto(fila: Detalle | undefined) {
  await ejecutarSp(app, 'dbo.SP_Catalogo_ActualizarProducto', {
    IDUsuarioAccion: { type: sql.Int, value: idAdmin },
    IDProducto: { type: sql.Int, value: fila?.IDProducto },
    IDCategoria: { type: sql.Int, value: fila?.IDCategoria },
    Nombre: { type: sql.NVarChar(150), value: fila?.Nombre },
    Descripcion: { type: sql.NVarChar(2000), value: null },
    Activo: { type: sql.Bit, value: false },
    Imagenes: texto(null),
    VersionEdicion: {
      type: sql.Int,
      value: await versionEdicion(admin, 'Productos', 'IDProducto', fila?.IDProducto ?? 0),
    },
  });
}

type Filtros = Partial<{
  Texto: string;
  IDCategoria: number;
  PrecioMin: number;
  PrecioMax: number;
  SoloDisponibles: boolean;
  IncluirInactivos: boolean;
  Pagina: number;
  TamanoPagina: number;
  OrdenarPor: string;
  Direccion: string;
}>;

function buscar(filtros: Filtros) {
  const tipos = {
    Texto: sql.NVarChar(100),
    IDCategoria: sql.Int,
    PrecioMin: sql.Decimal(18, 2),
    PrecioMax: sql.Decimal(18, 2),
    SoloDisponibles: sql.Bit,
    IncluirInactivos: sql.Bit,
    Pagina: sql.Int,
    TamanoPagina: sql.Int,
    OrdenarPor: sql.VarChar(20),
    Direccion: sql.VarChar(4),
  };
  const params = Object.fromEntries(
    Object.entries(filtros).map(([k, v]) => [k, { type: tipos[k as keyof typeof tipos], value: v }]),
  );
  return ejecutarSp<{
    IDProducto: number;
    Nombre: string;
    PrecioDesde: number;
    Disponible: boolean;
    TotalFilas: number;
  }>(app, 'dbo.SP_Catalogo_BuscarProductos', params);
}

async function bitacora(entidad: string, id: number) {
  const { recordset } = await admin
    .request()
    .input('e', sql.VarChar(50), entidad)
    .input('id', sql.BigInt, id)
    .query<{ Accion: string; ValorAnterior: string | null; ValorNuevo: string | null; IDUsuario: number }>(
      `SELECT Accion, ValorAnterior, ValorNuevo, IDUsuario FROM dbo.Bitacora
       WHERE Modulo = 'Catalogo' AND Entidad = @e AND IDEntidad = @id ORDER BY IDBitacora`,
    );
  return recordset;
}

describe('FR-102: categorías', () => {
  it('un ADMIN crea una categoría; nombre repetido (sin importar mayúsculas) → 50501', async () => {
    const nombre = `Ropa ${sufijo()}`;
    const { recordset } = await crearCategoria(nombre);
    expect(recordset[0]).toMatchObject({ Nombre: nombre, Activa: true });
    expect(await bitacora('Categoria', recordset[0]?.IDCategoria ?? 0)).toMatchObject([{ Accion: 'CREAR' }]);
    await esperarErrorSql(crearCategoria(nombre.toUpperCase()), 50501, 'CATEGORIA_DUPLICADA');
  });

  it('FR-101: un OPERADOR no gestiona el catálogo', async () => {
    const operador = await crearUsuarioDirecto(admin, { rol: 'OPERADOR' });
    await esperarErrorSql(crearCategoria(undefined, operador.idUsuario), 50003, 'PERMISO_DENEGADO');
  });

  it('desactivar registra DESACTIVAR y la oculta del listado público', async () => {
    const idCategoria = await nuevaCategoria();
    await ejecutarSp(app, 'dbo.SP_Catalogo_ActualizarCategoria', {
      IDUsuarioAccion: { type: sql.Int, value: idAdmin },
      VersionEdicion: { type: sql.Int, value: 1 },
      IDCategoria: { type: sql.Int, value: idCategoria },
      Nombre: { type: sql.NVarChar(100), value: `Renombrada ${sufijo()}` },
      Descripcion: { type: sql.NVarChar(500), value: 'Nueva descripción' },
      Activa: { type: sql.Bit, value: false },
    });
    expect((await bitacora('Categoria', idCategoria)).map((b) => b.Accion)).toEqual(['CREAR', 'DESACTIVAR']);

    const listar = (incluir: boolean) =>
      ejecutarSp<{ IDCategoria: number }>(app, 'dbo.SP_Catalogo_ListarCategorias', {
        IncluirInactivas: { type: sql.Bit, value: incluir },
      });
    expect((await listar(false)).recordset.map((c) => c.IDCategoria)).not.toContain(idCategoria);
    expect((await listar(true)).recordset.map((c) => c.IDCategoria)).toContain(idCategoria);
  });

  it('con productos no se elimina (50502); vacía se elimina y queda en bitácora', async () => {
    const conProductos = await nuevaCategoria();
    await crearProducto(conProductos, [{ sku: skuUnico(), precio: 10 }]);
    const eliminar = (id: number) =>
      ejecutarSp(app, 'dbo.SP_Catalogo_EliminarCategoria', {
        IDUsuarioAccion: { type: sql.Int, value: idAdmin },
        IDCategoria: { type: sql.Int, value: id },
      });
    await esperarErrorSql(eliminar(conProductos), 50502, 'CATEGORIA_CON_PRODUCTOS');

    const vacia = await nuevaCategoria();
    await eliminar(vacia);
    const existe = await admin
      .request()
      .input('id', vacia)
      .query('SELECT 1 FROM dbo.Categorias WHERE IDCategoria = @id');
    expect(existe.recordset).toHaveLength(0);
    expect((await bitacora('Categoria', vacia)).map((b) => b.Accion)).toEqual(['CREAR', 'ELIMINAR']);
  });
});

describe('revisión: casos borde de categorías', () => {
  it('una categoría usada por un cupón no se elimina (50505)', async () => {
    const idCategoria = await nuevaCategoria();
    await insertar(admin, 'Cupones', {
      Codigo: `CAT${sufijo().toUpperCase()}`,
      Tipo: 'PORCENTAJE',
      Valor: 10,
      VigenteDesde: new Date(),
      VigenteHasta: new Date(Date.now() + 86_400_000),
      IDCategoria: idCategoria,
    });
    await esperarErrorSql(
      ejecutarSp(app, 'dbo.SP_Catalogo_EliminarCategoria', {
        IDUsuarioAccion: { type: sql.Int, value: idAdmin },
        IDCategoria: { type: sql.Int, value: idCategoria },
      }),
      50505,
      'CATEGORIA_CON_CUPONES',
    );
  });

  it('un cambio solo de mayúsculas también queda en bitácora', async () => {
    const nombre = `minusculas ${sufijo()}`;
    const idCategoria = (await crearCategoria(nombre)).recordset[0]?.IDCategoria ?? 0;
    await ejecutarSp(app, 'dbo.SP_Catalogo_ActualizarCategoria', {
      IDUsuarioAccion: { type: sql.Int, value: idAdmin },
      VersionEdicion: { type: sql.Int, value: 1 },
      IDCategoria: { type: sql.Int, value: idCategoria },
      Nombre: { type: sql.NVarChar(100), value: nombre.toUpperCase() },
      Descripcion: { type: sql.NVarChar(500), value: null },
      Activa: { type: sql.Bit, value: true },
    });
    expect((await bitacora('Categoria', idCategoria)).map((b) => b.Accion)).toEqual(['CREAR', 'MODIFICAR']);
  });

  it('el listado cuenta aparte los productos visibles en la tienda', async () => {
    const idCategoria = await nuevaCategoria();
    await crearProducto(idCategoria, [{ sku: skuUnico(), precio: 5 }]);
    const oculto = await crearProducto(idCategoria, [{ sku: skuUnico(), precio: 5 }]);
    await desactivarProducto(oculto.recordset[0]);
    const { recordset } = await ejecutarSp<{
      IDCategoria: number;
      CantidadProductos: number;
      CantidadProductosActivos: number;
    }>(app, 'dbo.SP_Catalogo_ListarCategorias', { IncluirInactivas: { type: sql.Bit, value: false } });
    expect(recordset.find((c) => c.IDCategoria === idCategoria)).toMatchObject({
      CantidadProductos: 2,
      CantidadProductosActivos: 1,
    });
  });
});

describe('imágenes locales del catálogo', () => {
  it('acepta una ruta bajo /catalogo/', async () => {
    const { recordset } = await crearProducto(await nuevaCategoria(), [{ sku: skuUnico(), precio: 10 }], {
      imagenes: ['/catalogo/ropa.svg'],
    });
    expect(JSON.parse(recordset[0]?.Imagenes ?? '[]')).toEqual([
      expect.objectContaining({ Url: '/catalogo/ropa.svg' }),
    ]);
  });

  it.each([
    '/otra/ropa.svg',
    'catalogo/ropa.svg',
    '/catalogo/../secreto.svg',
    '/catalogo/a/b.svg',
    '/catalogo/%2e%2e/secreto.svg',
  ])('rechaza %s', async (ruta) => {
    await esperarErrorSql(
      crearProducto(await nuevaCategoria(), [{ sku: skuUnico(), precio: 10 }], { imagenes: [ruta] }),
      50001,
      'VALIDACION',
    );
  });
});

describe('FR-103 / FR-104 / FR-105: productos con variantes', () => {
  it('crea producto con variantes, atributos e imágenes en una transacción', async () => {
    const idCategoria = await nuevaCategoria();
    const [skuM, skuL] = [skuUnico(), skuUnico()];
    const { recordset } = await crearProducto(
      idCategoria,
      [
        { sku: skuM.toLowerCase(), precio: 149.9, existenciaInicial: 5, atributos: { Talla: 'M', Color: 'Rojo' } },
        { sku: skuL, precio: 159.9, atributos: { Talla: 'L', Color: 'Rojo' } },
      ],
      { imagenes: ['https://img.ejemplo.com/1.jpg', 'https://img.ejemplo.com/2.jpg'] },
    );
    const detalle = recordset[0];
    expect(detalle).toMatchObject({ IDCategoria: idCategoria, Activo: true });
    expect(JSON.parse(detalle?.Imagenes ?? '[]')).toHaveLength(2);

    const lista = variantes(detalle);
    expect(lista.map((v) => v.SKU).sort()).toEqual([skuL, skuM].sort());
    const m = lista.find((v) => v.SKU === skuM);
    expect(m).toMatchObject({ Precio: 149.9, ExistenciaFisica: 5, ExistenciaDisponible: 5 });
    expect(m?.Atributos).toEqual(
      expect.arrayContaining([
        { Atributo: 'Talla', Valor: 'M' },
        { Atributo: 'Color', Valor: 'Rojo' },
      ]),
    );

    // FR-105: la existencia inicial entra como ENTRADA del kardex, así la verificación cuadra.
    const kardex = await admin
      .request()
      .input('id', sql.Int, m?.IDVariante)
      .query<{ Codigo: string; Cantidad: number; Motivo: string; IDUsuario: number }>(
        `SELECT t.Codigo, k.Cantidad, k.Motivo, k.IDUsuario FROM dbo.Kardex AS k
         JOIN dbo.TiposMovimiento AS t ON t.IDTipoMovimiento = k.IDTipoMovimiento WHERE k.IDVariante = @id`,
      );
    expect(kardex.recordset).toEqual([
      { Codigo: 'ENTRADA', Cantidad: 5, Motivo: 'Existencia inicial', IDUsuario: idAdmin },
    ]);
    const sinKardex = await admin
      .request()
      .input('p', sql.Int, detalle?.IDProducto)
      .query(
        `SELECT d.* FROM dbo.VW_Inventario_DiferenciasKardex AS d
         JOIN dbo.Variantes AS v ON v.IDVariante = d.IDVariante WHERE v.IDProducto = @p`,
      );
    expect(sinKardex.recordset).toEqual([]);

    expect((await bitacora('Producto', detalle?.IDProducto ?? 0)).map((b) => b.Accion)).toEqual(['CREAR']);
  });

  it('reutiliza atributos y valores existentes', async () => {
    const idCategoria = await nuevaCategoria();
    const valor = `Valor ${sufijo()}`;
    await crearProducto(idCategoria, [{ sku: skuUnico(), precio: 1, atributos: { Material: valor } }]);
    await crearProducto(idCategoria, [{ sku: skuUnico(), precio: 1, atributos: { Material: valor } }]);
    const { recordset } = await admin
      .request()
      .input('v', sql.NVarChar(50), valor)
      .query<{ n: number }>('SELECT COUNT(*) AS n FROM dbo.AtributoValores WHERE Valor = @v');
    expect(recordset[0]?.n).toBe(1);
  });

  it.each([
    ['sin variantes', '[]'],
    ['JSON inválido', '{no es json'],
    ['precio cero', JSON.stringify([{ sku: 'X-CERO-1', precio: 0 }])],
    ['SKU con espacios', JSON.stringify([{ sku: 'A B', precio: 5 }])],
    ['SKU con caracteres fuera de A-Z 0-9 . _ -', JSON.stringify([{ sku: 'CAM-Ł', precio: 5 }])],
    ['existencia negativa', JSON.stringify([{ sku: 'X-NEG-1', precio: 5, existenciaInicial: -1 }])],
    [
      'SKU repetido en la misma petición',
      JSON.stringify([
        { sku: 'X-DUP-1', precio: 5 },
        { sku: 'x-dup-1', precio: 6 },
      ]),
    ],
  ])('rechaza %s → 50001', async (_caso, json) => {
    await esperarErrorSql(crearProducto(await nuevaCategoria(), json), 50001, 'VALIDACION');
  });

  it('rechaza una categoría inexistente', async () => {
    await esperarErrorSql(crearProducto(2_000_000_000, [{ sku: skuUnico(), precio: 5 }]), 50001, 'VALIDACION');
  });

  it('SKU que ya existe → 50503 y no deja nada a medias', async () => {
    const idCategoria = await nuevaCategoria();
    const sku = skuUnico();
    await crearProducto(idCategoria, [{ sku, precio: 5 }]);
    const nombre = `Huérfano ${sufijo()}`;
    await esperarErrorSql(crearProducto(idCategoria, [{ sku, precio: 5 }], { nombre }), 50503, 'SKU_DUPLICADO');
    const huerfano = await admin.request().input('n', nombre).query('SELECT 1 FROM dbo.Productos WHERE Nombre = @n');
    expect(huerfano.recordset).toHaveLength(0);
  });

  it('dos variantes con la misma combinación de atributos → 50504', async () => {
    await esperarErrorSql(
      crearProducto(await nuevaCategoria(), [
        { sku: skuUnico(), precio: 5, atributos: { Talla: 'S' } },
        { sku: skuUnico(), precio: 6, atributos: { Talla: 'S' } },
      ]),
      50504,
      'COMBINACION_DUPLICADA',
    );
  });

  it('agrega una variante a un producto existente', async () => {
    const { recordset } = await crearProducto(await nuevaCategoria(), [
      { sku: skuUnico(), precio: 5, atributos: { Talla: 'S' } },
    ]);
    const sku = skuUnico();
    const res = await ejecutarSp<Detalle>(app, 'dbo.SP_Catalogo_AgregarVariante', {
      IDUsuarioAccion: { type: sql.Int, value: idAdmin },
      IDProducto: { type: sql.Int, value: recordset[0]?.IDProducto },
      Variante: texto(JSON.stringify({ sku, precio: 7, existenciaInicial: 2, atributos: { Talla: 'M' } })),
    });
    expect(variantes(res.recordset[0]).map((v) => v.SKU)).toContain(sku);
  });
});

describe('FR-107: cambio de precio', () => {
  it('queda en bitácora con valor anterior y nuevo', async () => {
    const { recordset } = await crearProducto(await nuevaCategoria(), [{ sku: skuUnico(), precio: 100 }]);
    const idVariante = variantes(recordset[0])[0]?.IDVariante ?? 0;
    const res = await actualizarVariante(idVariante, 120.5);
    expect(variantes(res.recordset[0])[0]?.Precio).toBe(120.5);

    const [registro] = await bitacora('Variante', idVariante);
    expect(registro).toMatchObject({ Accion: 'MODIFICAR', IDUsuario: idAdmin });
    expect(JSON.parse(registro?.ValorAnterior ?? '{}')).toEqual({ Precio: 100 });
    expect(JSON.parse(registro?.ValorNuevo ?? '{}')).toEqual({ Precio: 120.5 });
  });

  it('RF-02-AC1: no altera el monto de pedidos ya realizados', async () => {
    const pedido = await crearPedido(admin);
    await actualizarVariante(pedido.idVariante, 999);
    const { recordset } = await admin
      .request()
      .input('id', sql.Int, pedido.idPedidoDetalle)
      .query<{ PrecioUnitario: number; TotalLinea: number }>(
        'SELECT PrecioUnitario, TotalLinea FROM dbo.PedidoDetalle WHERE IDPedidoDetalle = @id',
      );
    expect(recordset[0]).toEqual({ PrecioUnitario: 100, TotalLinea: 100 });
  });

  it('rechaza precio cero o negativo', async () => {
    const { recordset } = await crearProducto(await nuevaCategoria(), [{ sku: skuUnico(), precio: 100 }]);
    await esperarErrorSql(actualizarVariante(variantes(recordset[0])[0]?.IDVariante ?? 0, 0), 50001, 'VALIDACION');
  });
});

describe('FR-106: eliminar producto', () => {
  it('sin historial se borra con sus variantes', async () => {
    const { recordset } = await crearProducto(await nuevaCategoria(), [
      { sku: skuUnico(), precio: 5, atributos: { Talla: 'S' } },
    ]);
    const id = recordset[0]?.IDProducto ?? 0;
    expect((await eliminarProducto(id)).recordset[0]?.Accion).toBe('ELIMINADO');
    const quedan = await admin.request().input('id', id).query('SELECT 1 FROM dbo.Variantes WHERE IDProducto = @id');
    expect(quedan.recordset).toHaveLength(0);
    expect((await bitacora('Producto', id)).map((b) => b.Accion)).toEqual(['CREAR', 'ELIMINAR']);
  });

  it('con movimientos de kardex se desactiva', async () => {
    const { recordset } = await crearProducto(await nuevaCategoria(), [
      { sku: skuUnico(), precio: 5, existenciaInicial: 1 },
    ]);
    const id = recordset[0]?.IDProducto ?? 0;
    expect((await eliminarProducto(id)).recordset[0]?.Accion).toBe('DESACTIVADO');
    expect((await bitacora('Producto', id)).map((b) => b.Accion)).toEqual(['CREAR', 'DESACTIVAR']);
  });

  it('con ventas se desactiva y deja de mostrarse en la tienda', async () => {
    const pedido = await crearPedido(admin);
    const { recordset } = await admin
      .request()
      .input('id', pedido.idVariante)
      .query<{ IDProducto: number; Nombre: string }>(
        'SELECT p.IDProducto, p.Nombre FROM dbo.Productos p JOIN dbo.Variantes v ON v.IDProducto = p.IDProducto WHERE v.IDVariante = @id',
      );
    const producto = recordset[0];
    expect((await eliminarProducto(producto?.IDProducto ?? 0)).recordset[0]?.Accion).toBe('DESACTIVADO');
    const res = await buscar({ IDCategoria: pedido.idCategoria });
    expect(res.recordset).toHaveLength(0);
  });
});

describe('FR-108: búsqueda de la tienda', () => {
  async function catalogoDePrueba() {
    const idCategoria = await nuevaCategoria();
    const etiqueta = `zq${sufijo()}`;
    const camisa = await crearProducto(
      idCategoria,
      [
        { sku: skuUnico(), precio: 80, existenciaInicial: 0 },
        { sku: skuUnico(), precio: 120, existenciaInicial: 3, atributos: { Talla: 'L' } },
      ],
      { nombre: `Camisa ${etiqueta}`, descripcion: 'Algodón 100%' },
    );
    const gorra = await crearProducto(idCategoria, [{ sku: skuUnico(), precio: 45, existenciaInicial: 0 }], {
      nombre: `Gorra ${etiqueta}`,
    });
    const zapato = await crearProducto(idCategoria, [{ sku: skuUnico(), precio: 300, existenciaInicial: 1 }], {
      nombre: `Zapato ${etiqueta}`,
    });
    return {
      idCategoria,
      etiqueta,
      camisa: camisa.recordset[0],
      gorra: gorra.recordset[0],
      zapato: zapato.recordset[0],
    };
  }

  it('filtra por texto, ordena por precio (el menor de cada producto) y pagina', async () => {
    const { etiqueta } = await catalogoDePrueba();
    const pagina = await buscar({ Texto: etiqueta, OrdenarPor: 'Precio', Direccion: 'ASC', TamanoPagina: 2 });
    expect(pagina.recordset.map((p) => p.PrecioDesde)).toEqual([45, 80]);
    expect(pagina.recordset[0]?.TotalFilas).toBe(3);
  });

  it('busca por SKU, por descripción y trata los comodines como texto', async () => {
    const { camisa, idCategoria } = await catalogoDePrueba();
    const sku = variantes(camisa)[0]?.SKU ?? '';
    expect((await buscar({ Texto: sku })).recordset.map((p) => p.IDProducto)).toEqual([camisa?.IDProducto]);
    expect((await buscar({ Texto: 'Algodón 100%', IDCategoria: idCategoria })).recordset).toHaveLength(1);
    expect((await buscar({ Texto: '%', IDCategoria: idCategoria })).recordset).toHaveLength(1);
  });

  it('filtra por rango de precio y solo disponibles', async () => {
    const { idCategoria } = await catalogoDePrueba();
    const rango = await buscar({ IDCategoria: idCategoria, PrecioMin: 50, PrecioMax: 100 });
    expect(rango.recordset.map((p) => p.PrecioDesde)).toEqual([80]);
    const disponibles = await buscar({
      IDCategoria: idCategoria,
      SoloDisponibles: true,
      OrdenarPor: 'Nombre',
      Direccion: 'ASC',
    });
    expect(disponibles.recordset.map((p) => p.Nombre.split(' ')[0])).toEqual(['Camisa', 'Zapato']);
  });

  it('no muestra productos inactivos ni variantes inactivas', async () => {
    const { idCategoria, gorra, camisa } = await catalogoDePrueba();
    await desactivarProducto(gorra);
    expect((await bitacora('Producto', gorra?.IDProducto ?? 0)).map((b) => b.Accion)).toEqual(['CREAR', 'DESACTIVAR']);
    const barata = variantes(camisa).find((v) => v.Precio === 80);
    await actualizarVariante(barata?.IDVariante ?? 0, 80, false);

    const tienda = await buscar({ IDCategoria: idCategoria });
    expect(tienda.recordset.map((p) => p.IDProducto)).not.toContain(gorra?.IDProducto);
    expect(tienda.recordset.find((p) => p.IDProducto === camisa?.IDProducto)?.PrecioDesde).toBe(120);
    expect((await buscar({ IDCategoria: idCategoria, IncluirInactivos: true })).recordset).toHaveLength(3);
  });

  it('una categoría desactivada oculta sus productos', async () => {
    const { idCategoria } = await catalogoDePrueba();
    await admin
      .request()
      .input('id', idCategoria)
      .query('UPDATE dbo.Categorias SET Activa = 0 WHERE IDCategoria = @id');
    expect((await buscar({ IDCategoria: idCategoria })).recordset).toHaveLength(0);
  });

  it.each([
    ['orden fuera de la lista blanca', { OrdenarPor: 'HashContrasena' }],
    ['rango invertido', { PrecioMin: 100, PrecioMax: 10 }],
    ['página demasiado grande', { TamanoPagina: 101 }],
  ])('rechaza %s → 50001', async (_caso, filtros) => {
    await esperarErrorSql(buscar(filtros as Filtros), 50001, 'VALIDACION');
  });

  it('FR-109: el detalle público de un producto inactivo es 404', async () => {
    const { gorra } = await catalogoDePrueba();
    await desactivarProducto(gorra);
    const obtener = (publico: boolean) =>
      ejecutarSp<Detalle>(app, 'dbo.SP_Catalogo_ObtenerProducto', {
        IDProducto: { type: sql.Int, value: gorra?.IDProducto },
        Publico: { type: sql.Bit, value: publico },
      });
    await esperarErrorSql(obtener(true), 50004, 'NO_ENCONTRADO');
    expect((await obtener(false)).recordset[0]?.Activo).toBe(false);
  });
});
