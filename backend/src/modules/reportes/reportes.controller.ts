import type { Request, Response } from 'express';
import { usuarioDe } from '../../middlewares/auth.js';
import type { CarritosQuery, PeriodoQuery, TopProductosQuery, VentasQuery } from './reportes.schemas.js';
import * as servicio from './reportes.service.js';

// La base vuelve a comprobar que quien consulta es un administrador activo.
const accionDe = (req: Request) => usuarioDe(req).idUsuario;

export async function resumen(req: Request, res: Response) {
  res.json(await servicio.resumen(accionDe(req), req.validado?.query as PeriodoQuery));
}

export async function ventas(req: Request, res: Response) {
  res.json(await servicio.ventas(accionDe(req), req.validado?.query as VentasQuery));
}

export async function ventasPorCategoria(req: Request, res: Response) {
  res.json(await servicio.ventasPorCategoria(accionDe(req), req.validado?.query as PeriodoQuery));
}

export async function topProductos(req: Request, res: Response) {
  res.json(await servicio.topProductos(accionDe(req), req.validado?.query as TopProductosQuery));
}

export async function carritosAbandonados(req: Request, res: Response) {
  res.json(await servicio.carritosAbandonados(accionDe(req), req.validado?.query as CarritosQuery));
}
