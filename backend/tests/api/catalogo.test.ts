import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';

// RF-02 por HTTP: tienda pública (/api/catalogo) y gestión del administrador (/api/admin/catalogo).

const app = crearApp();
let comoAdmin: { Authorization: string };
let comoOperador: { Authorization: string };

beforeAll(async () => {
  const sa = await conexionAdmin();
  const admin = await crearUsuarioDirecto(sa, { rol: 'ADMIN' });
  const operador = await crearUsuarioDirecto(sa, { rol: 'OPERADOR' });
  comoAdmin = { Authorization: `Bearer ${firmarAccessToken(admin.idUsuario, 'ADMIN').accessToken}` };
  comoOperador = { Authorization: `Bearer ${firmarAccessToken(operador.idUsuario, 'OPERADOR').accessToken}` };
});

const sku = () => `API-${sufijo().toUpperCase()}`;

async function categoria(nombre = `Cat ${sufijo()}`): Promise<number> {
  const res = await request(app).post('/api/admin/catalogo/categorias').set(comoAdmin).send({ nombre });
  expect(res.status).toBe(201);
  return res.body.categoria.idCategoria as number;
}

async function producto(idCategoria: number, extra: object = {}) {
  const res = await request(app)
    .post('/api/admin/catalogo/productos')
    .set(comoAdmin)
    .send({
      idCategoria,
      nombre: `Camisa ${sufijo()}`,
      descripcion: 'Algodón',
      imagenes: ['https://img.ejemplo.com/camisa.jpg'],
      variantes: [
        { sku: sku(), precio: 149.9, existenciaInicial: 4, atributos: { Talla: 'M' } },
        { sku: sku(), precio: 99.5, atributos: { Talla: 'S' } },
      ],
      ...extra,
    });
  expect(res.status).toBe(201);
  return res.body.producto as {
    idProducto: number;
    variantes: { idVariante: number; sku: string; precio: number; existenciaFisica: number }[];
  };
}

describe('gestión de categorías (ADMIN)', () => {
  it('crea, actualiza y no permite duplicados', async () => {
    const nombre = `Hogar ${sufijo()}`;
    const id = await categoria(nombre);
    const duplicada = await request(app).post('/api/admin/catalogo/categorias').set(comoAdmin).send({ nombre });
    expect(duplicada.status).toBe(409);
    expect(duplicada.body.error.code).toBe('CATEGORIA_DUPLICADA');

    const res = await request(app)
      .put(`/api/admin/catalogo/categorias/${id}`)
      .set(comoAdmin)
      .send({ nombre: `${nombre} y jardín`, descripcion: null, activa: false, versionEdicion: 1 });
    expect(res.status).toBe(200);
    expect(res.body.categoria).toMatchObject({ idCategoria: id, activa: false });

    const publicas = await request(app).get('/api/catalogo/categorias');
    expect(publicas.body.items.map((c: { idCategoria: number }) => c.idCategoria)).not.toContain(id);
  });

  it('una categoría con productos no se elimina (409); vacía responde 204', async () => {
    const conProductos = await categoria();
    await producto(conProductos);
    const res = await request(app).delete(`/api/admin/catalogo/categorias/${conProductos}`).set(comoAdmin);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CATEGORIA_CON_PRODUCTOS');
    expect(
      (
        await request(app)
          .delete(`/api/admin/catalogo/categorias/${await categoria()}`)
          .set(comoAdmin)
      ).status,
    ).toBe(204);
  });

  it('FR-101: un OPERADOR recibe 403 y sin sesión 401', async () => {
    const operador = await request(app).post('/api/admin/catalogo/categorias').set(comoOperador).send({ nombre: 'X' });
    expect(operador.status).toBe(403);
    expect((await request(app).post('/api/admin/catalogo/categorias').send({ nombre: 'X' })).status).toBe(401);
  });
});

describe('gestión de productos (ADMIN)', () => {
  it('acepta una imagen local del catálogo', async () => {
    const creado = await producto(await categoria(), { imagenes: ['/catalogo/ropa.svg'] });
    const res = await request(app).get(`/api/catalogo/productos/${creado.idProducto}`);
    expect(res.body.producto.imagenes).toEqual(['/catalogo/ropa.svg']);
  });

  it('crea un producto con variantes; el SKU se normaliza', async () => {
    const id = await categoria();
    const codigo = `api-${sufijo()}`;
    const res = await request(app)
      .post('/api/admin/catalogo/productos')
      .set(comoAdmin)
      .send({ idCategoria: id, nombre: 'Gorra', variantes: [{ sku: codigo, precio: 45 }] });
    expect(res.status).toBe(201);
    expect(res.body.producto).toMatchObject({ idCategoria: id, nombre: 'Gorra', activo: true, imagenes: [] });
    expect(res.body.producto.variantes[0]).toMatchObject({
      sku: codigo.toUpperCase(),
      precio: 45,
      existenciaFisica: 0,
      existenciaReservada: 0,
      atributos: {},
    });
  });

  it.each([
    ['sin variantes', { variantes: [] }],
    ['precio con 3 decimales', { variantes: [{ sku: 'X-1', precio: 1.999 }] }],
    ['precio negativo', { variantes: [{ sku: 'X-1', precio: -5 }] }],
    ['existencia con decimales', { variantes: [{ sku: 'X-1', precio: 5, existenciaInicial: 1.5 }] }],
    ['imagen que no es URL', { imagenes: ['ftp://x'] }],
    ['imagen local fuera del catálogo', { imagenes: ['/otra/ropa.svg'] }],
    ['imagen local que sube de carpeta', { imagenes: ['/catalogo/../secreto.svg'] }],
    ['SKU con caracteres no permitidos', { variantes: [{ sku: 'CAM-Ł', precio: 5 }] }],
  ])('valida %s → 400', async (_caso, cambios) => {
    const res = await request(app)
      .post('/api/admin/catalogo/productos')
      .set(comoAdmin)
      .send({ idCategoria: 1, nombre: 'X', variantes: [{ sku: 'X-1', precio: 5 }], ...cambios });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDACION');
  });

  it('SKU repetido → 409 SKU_DUPLICADO', async () => {
    const p = await producto(await categoria());
    const res = await request(app)
      .post(`/api/admin/catalogo/productos/${p.idProducto}/variantes`)
      .set(comoAdmin)
      .send({ sku: p.variantes[0]?.sku, precio: 10, atributos: { Talla: 'XL' } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SKU_DUPLICADO');
  });

  it('guardar sobre datos viejos responde 409 y exige la versión', async () => {
    const p = await producto(await categoria());
    const idVariante = p.variantes[0]?.idVariante;
    const ruta = `/api/admin/catalogo/variantes/${idVariante}`;

    const sinVersion = await request(app).put(ruta).set(comoAdmin).send({ precio: 175, activa: true });
    expect(sinVersion.status).toBe(400);

    const primero = await request(app).put(ruta).set(comoAdmin).send({ precio: 175, activa: true, versionEdicion: 1 });
    expect(
      primero.body.producto.variantes.find((v: { idVariante: number }) => v.idVariante === idVariante).versionEdicion,
    ).toBe(2);

    const viejo = await request(app).put(ruta).set(comoAdmin).send({ precio: 180, activa: true, versionEdicion: 1 });
    expect(viejo.status).toBe(409);
    expect(viejo.body.error.code).toBe('EDICION_DESACTUALIZADA');
  });

  it('producto y categoría exponen su versión al panel, no a la tienda', async () => {
    const id = await categoria();
    const p = await producto(id);

    expect(p).toMatchObject({ versionEdicion: 1 });
    const lista = await request(app).get('/api/admin/catalogo/categorias').set(comoAdmin);
    expect(lista.body.items.find((c: { idCategoria: number }) => c.idCategoria === id).versionEdicion).toBe(1);
    const tienda = await request(app).get(`/api/catalogo/productos/${p.idProducto}`);
    expect(JSON.stringify(tienda.body)).not.toContain('versionEdicion');
  });

  it('cambia el precio de una variante y la desactiva', async () => {
    const p = await producto(await categoria());
    const variante = p.variantes[0];
    const res = await request(app)
      .put(`/api/admin/catalogo/variantes/${variante?.idVariante}`)
      .set(comoAdmin)
      .send({ precio: 175, activa: false, versionEdicion: 1 });
    expect(res.status).toBe(200);
    expect(
      res.body.producto.variantes.find((v: { idVariante: number }) => v.idVariante === variante?.idVariante),
    ).toMatchObject({
      precio: 175,
      activa: false,
    });
  });

  it('eliminar: sin historial ELIMINADO, con kardex DESACTIVADO', async () => {
    const id = await categoria();
    const sinHistorial = await request(app)
      .post('/api/admin/catalogo/productos')
      .set(comoAdmin)
      .send({ idCategoria: id, nombre: 'Temporal', variantes: [{ sku: sku(), precio: 5 }] });
    const borrado = await request(app)
      .delete(`/api/admin/catalogo/productos/${sinHistorial.body.producto.idProducto}`)
      .set(comoAdmin);
    expect(borrado.body).toEqual({ accion: 'ELIMINADO' });

    const conKardex = await producto(id);
    const desactivado = await request(app)
      .delete(`/api/admin/catalogo/productos/${conKardex.idProducto}`)
      .set(comoAdmin);
    expect(desactivado.body).toEqual({ accion: 'DESACTIVADO' });
    expect((await request(app).get(`/api/catalogo/productos/${conKardex.idProducto}`)).status).toBe(404);
    expect(
      (await request(app).get(`/api/admin/catalogo/productos/${conKardex.idProducto}`).set(comoAdmin)).body.producto
        .activo,
    ).toBe(false);
  });
});

describe('tienda pública', () => {
  it('busca con filtros, orden y paginación', async () => {
    const id = await categoria();
    await producto(id);
    await producto(id);
    const res = await request(app)
      .get('/api/catalogo/productos')
      .query({ categoria: id, sort: 'precio', order: 'asc', pageSize: 1, disponibles: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 1, total: 2 });
    expect(res.body.items[0]).toMatchObject({
      idCategoria: id,
      precioDesde: 99.5,
      precioHasta: 149.9,
      disponible: true,
      imagenUrl: 'https://img.ejemplo.com/camisa.jpg',
    });
  });

  it('una página después de la última sigue informando el total', async () => {
    const id = await categoria();
    await producto(id);
    const res = await request(app).get('/api/catalogo/productos').query({ categoria: id, page: 5 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], page: 5, total: 1 });
  });

  it('filtros de precio vacíos equivalen a no filtrar', async () => {
    const id = await categoria();
    await producto(id);
    const res = await request(app)
      .get('/api/catalogo/productos')
      .query({ categoria: id, precioMin: '', precioMax: '' });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
  });

  it.each([
    ['orden no permitido', { sort: 'hashContrasena' }],
    ['rango invertido', { precioMin: 100, precioMax: 1 }],
    ['página demasiado grande', { pageSize: 101 }],
    ['precio fuera de rango', { precioMax: 1e20 }],
  ])('rechaza %s → 400', async (_caso, query) => {
    expect((await request(app).get('/api/catalogo/productos').query(query)).status).toBe(400);
  });

  it('FR-109: el detalle público no expone existencia física ni reservada', async () => {
    const p = await producto(await categoria());
    const res = await request(app).get(`/api/catalogo/productos/${p.idProducto}`);
    expect(res.status).toBe(200);
    const m = res.body.producto.variantes.find((v: { precio: number }) => v.precio === 149.9);
    expect(m).toEqual({
      idVariante: expect.any(Number),
      sku: expect.any(String),
      precio: 149.9,
      atributos: { Talla: 'M' },
      existenciaDisponible: 4,
      disponible: true,
    });
  });
});
