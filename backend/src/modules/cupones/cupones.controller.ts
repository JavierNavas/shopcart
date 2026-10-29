import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import { cuponActualizarBody, cuponBody, cuponesQuery } from './cupones.schemas.js';
import * as servicio from './cupones.service.js';

export const listar = manejador({ query: cuponesQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.listar(sesion.idUsuario, query));
});

export const obtener = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json({ cupon: await servicio.obtener(sesion.idUsuario, params.id) });
});

export const crear = manejador({ body: cuponBody }, async ({ body, sesion }, res) => {
  res.status(201).json({ cupon: await servicio.crear(sesion.idUsuario, body) });
});

export const actualizar = manejador(
  { params: idParams, body: cuponActualizarBody },
  async ({ params, body, sesion }, res) => {
    res.json({ cupon: await servicio.actualizar(sesion.idUsuario, params.id, body) });
  },
);

export const eliminar = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json(await servicio.eliminar(sesion.idUsuario, params.id));
});
