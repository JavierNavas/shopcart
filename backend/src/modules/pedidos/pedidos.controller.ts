import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { CambiarEstadoBody, DevolucionBody, PedidosQuery } from './pedidos.schemas.js';
import * as servicio from './pedidos.service.js';

// Quién actúa sale de la sesión; la base decide qué puede ver y hacer según su rol.
const accionDe = (req: Request) => usuarioDe(req).idUsuario;
const idDe = (req: Request) => (req.validado?.params as { id: number }).id;

export async function listar(req: Request, res: Response) {
  res.json(await servicio.listar(accionDe(req), req.validado?.query as PedidosQuery));
}

export async function obtener(req: Request, res: Response) {
  res.json({ pedido: await servicio.obtener(accionDe(req), idDe(req)) });
}

export async function cambiarEstado(req: Request, res: Response) {
  res.json({ pedido: await servicio.cambiarEstado(accionDe(req), idDe(req), req.validado?.body as CambiarEstadoBody) });
}

export async function registrarDevolucion(req: Request, res: Response) {
  res.status(201).json({ pedido: await servicio.registrarDevolucion(accionDe(req), idDe(req), req.validado?.body as DevolucionBody) });
}
