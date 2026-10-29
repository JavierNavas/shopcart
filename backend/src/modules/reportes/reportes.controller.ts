import { manejador } from '../../http/manejador.js';
import { carritosQuery, periodoQuery, topProductosQuery, ventasQuery } from './reportes.schemas.js';
import * as servicio from './reportes.service.js';

// La base vuelve a comprobar que quien consulta es un administrador activo.

export const resumen = manejador({ query: periodoQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.resumen(sesion.idUsuario, query));
});

export const ventas = manejador({ query: ventasQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.ventas(sesion.idUsuario, query));
});

export const ventasPorCategoria = manejador({ query: periodoQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.ventasPorCategoria(sesion.idUsuario, query));
});

export const topProductos = manejador({ query: topProductosQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.topProductos(sesion.idUsuario, query));
});

export const carritosAbandonados = manejador({ query: carritosQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.carritosAbandonados(sesion.idUsuario, query));
});
