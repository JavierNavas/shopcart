import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import {
  busquedaQuery,
  categoriaActualizarBody,
  categoriaBody,
  productoActualizarBody,
  productoBody,
  varianteActualizarBody,
  varianteBody,
} from './catalogo.schemas.js';
import * as servicio from './catalogo.service.js';

// ---- Tienda (pública) ----

export const buscar = manejador({ query: busquedaQuery }, async ({ query }, res) => {
  res.json(await servicio.buscar(query));
});

export const detalle = manejador({ params: idParams }, async ({ params }, res) => {
  res.json({ producto: await servicio.detallePublico(params.id) });
});

export const categorias = manejador({}, async (_ctx, res) => {
  res.json({ items: await servicio.categoriasPublicas() });
});

// ---- Administración ----

export const buscarAdmin = manejador({ query: busquedaQuery }, async ({ query }, res) => {
  res.json(await servicio.buscar(query, true));
});

export const detalleAdmin = manejador({ params: idParams }, async ({ params }, res) => {
  res.json({ producto: await servicio.detalleAdmin(params.id) });
});

export const todasLasCategorias = manejador({}, async (_ctx, res) => {
  res.json({ items: await servicio.todasLasCategorias() });
});

export const crearCategoria = manejador({ body: categoriaBody }, async ({ body, sesion }, res) => {
  res.status(201).json({ categoria: await servicio.crearCategoria(sesion.idUsuario, body) });
});

export const actualizarCategoria = manejador(
  { params: idParams, body: categoriaActualizarBody },
  async ({ params, body, sesion }, res) => {
    res.json({ categoria: await servicio.actualizarCategoria(sesion.idUsuario, params.id, body) });
  },
);

export const eliminarCategoria = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  await servicio.eliminarCategoria(sesion.idUsuario, params.id);
  res.status(204).end();
});

export const crearProducto = manejador({ body: productoBody }, async ({ body, sesion }, res) => {
  res.status(201).json({ producto: await servicio.crearProducto(sesion.idUsuario, body) });
});

export const actualizarProducto = manejador(
  { params: idParams, body: productoActualizarBody },
  async ({ params, body, sesion }, res) => {
    res.json({ producto: await servicio.actualizarProducto(sesion.idUsuario, params.id, body) });
  },
);

export const eliminarProducto = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json(await servicio.eliminarProducto(sesion.idUsuario, params.id));
});

export const agregarVariante = manejador(
  { params: idParams, body: varianteBody },
  async ({ params, body, sesion }, res) => {
    res.status(201).json({ producto: await servicio.agregarVariante(sesion.idUsuario, params.id, body) });
  },
);

export const actualizarVariante = manejador(
  { params: idParams, body: varianteActualizarBody },
  async ({ params, body, sesion }, res) => {
    res.json({ producto: await servicio.actualizarVariante(sesion.idUsuario, params.id, body.precio, body.activa) });
  },
);
