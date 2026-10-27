import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type {
  BusquedaQuery,
  CategoriaActualizarBody,
  CategoriaBody,
  ProductoActualizarBody,
  ProductoBody,
  VarianteBody,
} from './catalogo.schemas.js';
import * as servicio from './catalogo.service.js';

const idDe = (req: Request) => (req.validado?.params as { id: number }).id;
const accionDe = (req: Request) => usuarioDe(req).idUsuario;

// ---- Tienda (pública) ----

export async function buscar(req: Request, res: Response) {
  res.json(await servicio.buscar(req.validado?.query as BusquedaQuery));
}

export async function detalle(req: Request, res: Response) {
  res.json({ producto: await servicio.detallePublico(idDe(req)) });
}

export async function categorias(_req: Request, res: Response) {
  res.json({ items: await servicio.categoriasPublicas() });
}

// ---- Administración ----

export async function buscarAdmin(req: Request, res: Response) {
  res.json(await servicio.buscar(req.validado?.query as BusquedaQuery, true));
}

export async function detalleAdmin(req: Request, res: Response) {
  res.json({ producto: await servicio.detalleAdmin(idDe(req)) });
}

export async function todasLasCategorias(_req: Request, res: Response) {
  res.json({ items: await servicio.todasLasCategorias() });
}

export async function crearCategoria(req: Request, res: Response) {
  res.status(201).json({ categoria: await servicio.crearCategoria(accionDe(req), req.validado?.body as CategoriaBody) });
}

export async function actualizarCategoria(req: Request, res: Response) {
  const datos = req.validado?.body as CategoriaActualizarBody;
  res.json({ categoria: await servicio.actualizarCategoria(accionDe(req), idDe(req), datos) });
}

export async function eliminarCategoria(req: Request, res: Response) {
  await servicio.eliminarCategoria(accionDe(req), idDe(req));
  res.status(204).end();
}

export async function crearProducto(req: Request, res: Response) {
  res.status(201).json({ producto: await servicio.crearProducto(accionDe(req), req.validado?.body as ProductoBody) });
}

export async function actualizarProducto(req: Request, res: Response) {
  const datos = req.validado?.body as ProductoActualizarBody;
  res.json({ producto: await servicio.actualizarProducto(accionDe(req), idDe(req), datos) });
}

export async function eliminarProducto(req: Request, res: Response) {
  res.json(await servicio.eliminarProducto(accionDe(req), idDe(req)));
}

export async function agregarVariante(req: Request, res: Response) {
  const variante = req.validado?.body as VarianteBody;
  res.status(201).json({ producto: await servicio.agregarVariante(accionDe(req), idDe(req), variante) });
}

export async function actualizarVariante(req: Request, res: Response) {
  const { precio, activa } = req.validado?.body as { precio: number; activa: boolean };
  res.json({ producto: await servicio.actualizarVariante(accionDe(req), idDe(req), precio, activa) });
}
