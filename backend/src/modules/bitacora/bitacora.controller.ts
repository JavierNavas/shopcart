import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { BitacoraQuery } from './bitacora.schemas.js';
import * as servicio from './bitacora.service.js';

export async function listar(req: Request, res: Response) {
  res.json(await servicio.listar(usuarioDe(req).idUsuario, req.validado?.query as BitacoraQuery));
}
