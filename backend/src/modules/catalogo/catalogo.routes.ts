import { Router } from 'express';
import { idParams } from '../../http/comunes.js';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './catalogo.controller.js';
import {
  busquedaQuery,
  categoriaActualizarBody,
  categoriaBody,
  productoActualizarBody,
  productoBody,
  varianteActualizarBody,
  varianteBody,
} from './catalogo.schemas.js';

/** Tienda: rutas públicas, solo productos activos (montadas en /api/catalogo). */
export function crearRutasTienda(): Router {
  const rutas = Router();
  rutas.get('/categorias', controlador.categorias);
  rutas.get('/productos', validate({ query: busquedaQuery }), controlador.buscar);
  rutas.get('/productos/:id', validate({ params: idParams }), controlador.detalle);
  return rutas;
}

/** Gestión del catálogo, solo ADMIN (montadas en /api/admin/catalogo). */
export function crearRutasAdminCatalogo(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/categorias', controlador.todasLasCategorias);
  rutas.post('/categorias', validate({ body: categoriaBody }), controlador.crearCategoria);
  rutas.put('/categorias/:id', validate({ params: idParams, body: categoriaActualizarBody }), controlador.actualizarCategoria);
  rutas.delete('/categorias/:id', validate({ params: idParams }), controlador.eliminarCategoria);

  rutas.get('/productos', validate({ query: busquedaQuery }), controlador.buscarAdmin);
  rutas.post('/productos', validate({ body: productoBody }), controlador.crearProducto);
  rutas.get('/productos/:id', validate({ params: idParams }), controlador.detalleAdmin);
  rutas.put('/productos/:id', validate({ params: idParams, body: productoActualizarBody }), controlador.actualizarProducto);
  rutas.delete('/productos/:id', validate({ params: idParams }), controlador.eliminarProducto);
  rutas.post('/productos/:id/variantes', validate({ params: idParams, body: varianteBody }), controlador.agregarVariante);

  rutas.put('/variantes/:id', validate({ params: idParams, body: varianteActualizarBody }), controlador.actualizarVariante);
  return rutas;
}
