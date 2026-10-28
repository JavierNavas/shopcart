import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { PagarBody } from './checkout.schemas.js';
import * as servicio from './checkout.service.js';

// El cliente sale de la sesión; un checkout de otro cliente no existe para él (404).
const clienteDe = (req: Request) => usuarioDe(req).idUsuario;
const idDe = (req: Request) => (req.validado?.params as { id: number }).id;

export async function iniciar(req: Request, res: Response) {
  const { idDireccion } = req.validado?.body as { idDireccion: number };
  res.status(201).json({ checkout: await servicio.iniciar(clienteDe(req), idDireccion) });
}

export async function obtener(req: Request, res: Response) {
  res.json({ checkout: await servicio.obtener(clienteDe(req), idDe(req)) });
}

export async function cancelar(req: Request, res: Response) {
  res.json({ checkout: await servicio.cancelar(clienteDe(req), idDe(req)) });
}

export async function pagar(req: Request, res: Response) {
  const clave = (req.validado?.headers as { 'idempotency-key': string })['idempotency-key'];
  const { pedido, repetido } = await servicio.pagar(clienteDe(req), idDe(req), clave, req.validado?.body as PagarBody);
  // 201 la primera vez; 200 cuando la clave ya tenía resultado (mismo pedido, sin otro cobro).
  res.status(repetido ? 200 : 201).setHeader('Idempotent-Replayed', String(repetido));
  res.json({ pedido });
}
