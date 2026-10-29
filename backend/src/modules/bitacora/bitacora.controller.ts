import { manejador } from '../../http/manejador.js';
import { bitacoraQuery } from './bitacora.schemas.js';
import * as servicio from './bitacora.service.js';

export const listar = manejador({ query: bitacoraQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.listar(sesion.idUsuario, query));
});
