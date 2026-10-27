import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { Dueno } from './carrito.repository.js';
import type { AgregarBody } from './carrito.schemas.js';
import * as servicio from './carrito.service.js';

// El dueño sale de la sesión; solo sin sesión se usa el token de invitado (nunca un id de carrito).
function duenoDe(req: Request): Dueno {
  if (req.usuario) return { idUsuario: req.usuario.idUsuario };
  return { token: (req.validado?.headers as { 'x-carrito-token'?: string } | undefined)?.['x-carrito-token'] };
}
const varianteDe = (req: Request) => (req.validado?.params as { idVariante: number }).idVariante;
const cantidadDe = (req: Request) => (req.validado?.body as { cantidad: number }).cantidad;

export async function obtener(req: Request, res: Response) {
  res.json({ carrito: await servicio.obtener(duenoDe(req)) });
}

export async function agregar(req: Request, res: Response) {
  const { idVariante, cantidad } = req.validado?.body as AgregarBody;
  res.json({ carrito: await servicio.agregar(duenoDe(req), idVariante, cantidad) });
}

export async function cambiarCantidad(req: Request, res: Response) {
  res.json({ carrito: await servicio.cambiarCantidad(duenoDe(req), varianteDe(req), cantidadDe(req)) });
}

export async function quitar(req: Request, res: Response) {
  res.json({ carrito: await servicio.quitar(duenoDe(req), varianteDe(req)) });
}

export async function vaciar(req: Request, res: Response) {
  res.json({ carrito: await servicio.vaciar(duenoDe(req)) });
}

export async function aplicarCupon(req: Request, res: Response) {
  const { codigo } = req.validado?.body as { codigo: string };
  res.json({ carrito: await servicio.aplicarCupon(usuarioDe(req).idUsuario, codigo) });
}

export async function quitarCupon(req: Request, res: Response) {
  res.json({ carrito: await servicio.quitarCupon(usuarioDe(req).idUsuario) });
}

export async function fusionar(req: Request, res: Response) {
  const token = (req.validado?.headers as { 'x-carrito-token': string })['x-carrito-token'];
  res.json({ carrito: await servicio.fusionar(usuarioDe(req).idUsuario, token) });
}
