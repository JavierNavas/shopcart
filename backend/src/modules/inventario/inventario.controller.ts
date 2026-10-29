import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import { ajusteBody, entradaBody, existenciasQuery, kardexQuery } from './inventario.schemas.js';
import * as servicio from './inventario.service.js';

export const entrada = manejador({ params: idParams, body: entradaBody }, async ({ params, body, sesion }, res) => {
  res.status(201).json({ existencia: await servicio.registrarEntrada(sesion.idUsuario, params.id, body) });
});

export const ajuste = manejador({ params: idParams, body: ajusteBody }, async ({ params, body, sesion }, res) => {
  res.status(201).json({ existencia: await servicio.ajustar(sesion.idUsuario, params.id, body) });
});

export const kardex = manejador({ params: idParams, query: kardexQuery }, async ({ params, query, sesion }, res) => {
  res.json(await servicio.kardex(sesion.idUsuario, params.id, query.page, query.pageSize));
});

export const existencias = manejador({ query: existenciasQuery }, async ({ query, sesion }, res) => {
  res.json(await servicio.existencias(sesion.idUsuario, query));
});

export const verificacion = manejador({}, async ({ sesion }, res) => {
  res.json(await servicio.verificar(sesion.idUsuario));
});
