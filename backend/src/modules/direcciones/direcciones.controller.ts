import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { DireccionBody } from './direcciones.schemas.js';
import * as servicio from './direcciones.service.js';

// El dueño siempre es el cliente de la sesión; el id de la URL solo elige entre sus direcciones.
const clienteDe = (req: Request) => usuarioDe(req).idUsuario;
const idDe = (req: Request) => (req.validado?.params as { id: number }).id;
const datosDe = (req: Request) => req.validado?.body as DireccionBody;

export async function listar(req: Request, res: Response) {
  res.json(await servicio.listar(clienteDe(req)));
}

export async function crear(req: Request, res: Response) {
  res.status(201).json({ direccion: await servicio.crear(clienteDe(req), datosDe(req)) });
}

export async function actualizar(req: Request, res: Response) {
  res.json({ direccion: await servicio.actualizar(clienteDe(req), idDe(req), datosDe(req)) });
}

export async function eliminar(req: Request, res: Response) {
  await servicio.eliminar(clienteDe(req), idDe(req));
  res.status(204).end();
}
