import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { AjusteBody, EntradaBody, ExistenciasQuery } from './inventario.schemas.js';
import * as servicio from './inventario.service.js';

const idDe = (req: Request) => (req.validado?.params as { id: number }).id;
const accionDe = (req: Request) => usuarioDe(req).idUsuario;

export async function entrada(req: Request, res: Response) {
  res.status(201).json({ existencia: await servicio.registrarEntrada(accionDe(req), idDe(req), req.validado?.body as EntradaBody) });
}

export async function ajuste(req: Request, res: Response) {
  res.status(201).json({ existencia: await servicio.ajustar(accionDe(req), idDe(req), req.validado?.body as AjusteBody) });
}

export async function kardex(req: Request, res: Response) {
  const { page, pageSize } = req.validado?.query as { page: number; pageSize: number };
  res.json(await servicio.kardex(accionDe(req), idDe(req), page, pageSize));
}

export async function existencias(req: Request, res: Response) {
  res.json(await servicio.existencias(accionDe(req), req.validado?.query as ExistenciasQuery));
}

export async function verificacion(req: Request, res: Response) {
  res.json(await servicio.verificar(accionDe(req)));
}
