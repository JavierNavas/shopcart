import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import { crearBody, estadoBody, listarQuery, rolBody } from './usuarios.schemas.js';
import * as servicio from './usuarios.service.js';

// @IDUsuarioAccion siempre es el admin del token, nunca un dato del request.

export const listar = manejador({ query: listarQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.listar(sesion.idUsuario, query));
});

export const obtener = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json({ usuario: await servicio.obtener(sesion.idUsuario, params.id) });
});

export const crear = manejador({ body: crearBody }, async ({ body, sesion }, res) => {
  res.status(201).json({ usuario: await servicio.crear(sesion.idUsuario, body) });
});

export const cambiarEstado = manejador(
  { params: idParams, body: estadoBody },
  async ({ params, body, sesion }, res) => {
    res.json({ usuario: await servicio.cambiarEstado(sesion.idUsuario, params.id, body.activo) });
  },
);

export const cambiarRol = manejador({ params: idParams, body: rolBody }, async ({ params, body, sesion }, res) => {
  res.json({ usuario: await servicio.cambiarRol(sesion.idUsuario, params.id, body.rol) });
});
