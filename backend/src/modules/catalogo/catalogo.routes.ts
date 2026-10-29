import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import * as controlador from './catalogo.controller.js';

/** Tienda: rutas públicas, solo productos activos (montadas en /api/catalogo). */
export function crearRutasTienda(): Router {
  const rutas = Router();
  rutas.get('/categorias', controlador.categorias);
  rutas.get('/productos', controlador.buscar);
  rutas.get('/productos/:id', controlador.detalle);
  return rutas;
}

/** Gestión del catálogo, solo ADMIN (montadas en /api/admin/catalogo). */
export function crearRutasAdminCatalogo(): Router {
  const rutas = Router();
  rutas.use(autenticar, requireRole('ADMIN'));

  rutas.get('/categorias', controlador.todasLasCategorias);
  rutas.post('/categorias', controlador.crearCategoria);
  rutas.put('/categorias/:id', controlador.actualizarCategoria);
  rutas.delete('/categorias/:id', controlador.eliminarCategoria);

  rutas.get('/productos', controlador.buscarAdmin);
  rutas.post('/productos', controlador.crearProducto);
  rutas.get('/productos/:id', controlador.detalleAdmin);
  rutas.put('/productos/:id', controlador.actualizarProducto);
  rutas.delete('/productos/:id', controlador.eliminarProducto);
  rutas.post('/productos/:id/variantes', controlador.agregarVariante);

  rutas.put('/variantes/:id', controlador.actualizarVariante);
  return rutas;
}
