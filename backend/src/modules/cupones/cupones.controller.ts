import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { CuponActualizarBody, CuponBody, CuponesQuery } from './cupones.schemas.js';
import * as servicio from './cupones.service.js';

const idDe = (req: Request) => (req.validado?.params as { id: number }).id;
const accionDe = (req: Request) => usuarioDe(req).idUsuario;

export async function listar(req: Request, res: Response) {
  res.json(await servicio.listar(accionDe(req), req.validado?.query as CuponesQuery));
}

export async function obtener(req: Request, res: Response) {
  res.json({ cupon: await servicio.obtener(accionDe(req), idDe(req)) });
}

export async function crear(req: Request, res: Response) {
  res.status(201).json({ cupon: await servicio.crear(accionDe(req), req.validado?.body as CuponBody) });
}

export async function actualizar(req: Request, res: Response) {
  res.json({ cupon: await servicio.actualizar(accionDe(req), idDe(req), req.validado?.body as CuponActualizarBody) });
}

export async function eliminar(req: Request, res: Response) {
  res.json(await servicio.eliminar(accionDe(req), idDe(req)));
}
