import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import { direccionBody } from './direcciones.schemas.js';
import * as servicio from './direcciones.service.js';

// El dueño siempre es el cliente de la sesión; el id de la URL solo elige entre sus direcciones.

export const listar = manejador({}, async ({ sesion }, res) => {
  res.json(await servicio.listar(sesion.idUsuario));
});

export const crear = manejador({ body: direccionBody }, async ({ body, sesion }, res) => {
  res.status(201).json({ direccion: await servicio.crear(sesion.idUsuario, body) });
});

export const actualizar = manejador(
  { params: idParams, body: direccionBody },
  async ({ params, body, sesion }, res) => {
    res.json({ direccion: await servicio.actualizar(sesion.idUsuario, params.id, body) });
  },
);

export const eliminar = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  await servicio.eliminar(sesion.idUsuario, params.id);
  res.status(204).end();
});
