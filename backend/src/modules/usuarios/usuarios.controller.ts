import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { CodigoRol } from '../../types/express.js';
import type { CrearBody, ListarQuery } from './usuarios.schemas.js';
import * as servicio from './usuarios.service.js';

// @IDUsuarioAccion siempre es el admin del token, nunca un dato del request.

const idDe = (req: Request) => (req.validado?.params as { id: number }).id;

export async function listar(req: Request, res: Response) {
  res.json(await servicio.listar(usuarioDe(req).idUsuario, req.validado?.query as ListarQuery));
}

export async function obtener(req: Request, res: Response) {
  res.json({ usuario: await servicio.obtener(usuarioDe(req).idUsuario, idDe(req)) });
}

export async function crear(req: Request, res: Response) {
  res.status(201).json({ usuario: await servicio.crear(usuarioDe(req).idUsuario, req.validado?.body as CrearBody) });
}

export async function cambiarEstado(req: Request, res: Response) {
  const { activo } = req.validado?.body as { activo: boolean };
  res.json({ usuario: await servicio.cambiarEstado(usuarioDe(req).idUsuario, idDe(req), activo) });
}

export async function cambiarRol(req: Request, res: Response) {
  const { rol } = req.validado?.body as { rol: CodigoRol };
  res.json({ usuario: await servicio.cambiarRol(usuarioDe(req).idUsuario, idDe(req), rol) });
}
