import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import { cambiarEstadoBody, devolucionBody, pedidosQuery } from './pedidos.schemas.js';
import * as servicio from './pedidos.service.js';

// Quién actúa sale de la sesión; la base decide qué puede ver y hacer según su rol.

export const listar = manejador({ query: pedidosQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.listar(sesion.idUsuario, query));
});

export const obtener = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json({ pedido: await servicio.obtener(sesion.idUsuario, params.id) });
});

export const cambiarEstado = manejador(
  { params: idParams, body: cambiarEstadoBody },
  async ({ params, body, sesion }, res) => {
    res.json({ pedido: await servicio.cambiarEstado(sesion.idUsuario, params.id, body) });
  },
);

export const registrarDevolucion = manejador(
  { params: idParams, body: devolucionBody },
  async ({ params, body, sesion }, res) => {
    res.status(201).json({ pedido: await servicio.registrarDevolucion(sesion.idUsuario, params.id, body) });
  },
);
