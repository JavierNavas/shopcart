import type { Request } from 'express';
import { manejador } from '../../http/manejador.js';
import { aplicarCuponBody } from '../cupones/cupones.schemas.js';
import type { Dueno } from './carrito.repository.js';
import { agregarBody, cantidadBody, carritoHeaders, tokenObligatorio, varianteParams } from './carrito.schemas.js';
import * as servicio from './carrito.service.js';

// El dueño sale de la sesión; solo sin sesión se usa el token de invitado (nunca un id de carrito).
const duenoDe = (req: Request, token: string | undefined): Dueno =>
  req.usuario ? { idUsuario: req.usuario.idUsuario } : { token };

export const obtener = manejador({ headers: carritoHeaders }, async ({ req, headers }, res) => {
  res.json({ carrito: await servicio.obtener(duenoDe(req, headers['x-carrito-token'])) });
});

export const agregar = manejador(
  { headers: carritoHeaders, body: agregarBody },
  async ({ req, headers, body }, res) => {
    res.json({
      carrito: await servicio.agregar(duenoDe(req, headers['x-carrito-token']), body.idVariante, body.cantidad),
    });
  },
);

export const cambiarCantidad = manejador(
  { headers: carritoHeaders, params: varianteParams, body: cantidadBody },
  async ({ req, headers, params, body }, res) => {
    const dueno = duenoDe(req, headers['x-carrito-token']);
    res.json({ carrito: await servicio.cambiarCantidad(dueno, params.idVariante, body.cantidad) });
  },
);

export const quitar = manejador(
  { headers: carritoHeaders, params: varianteParams },
  async ({ req, headers, params }, res) => {
    res.json({ carrito: await servicio.quitar(duenoDe(req, headers['x-carrito-token']), params.idVariante) });
  },
);

export const vaciar = manejador({ headers: carritoHeaders }, async ({ req, headers }, res) => {
  res.json({ carrito: await servicio.vaciar(duenoDe(req, headers['x-carrito-token'])) });
});

export const aplicarCupon = manejador({ body: aplicarCuponBody }, async ({ body, sesion }, res) => {
  res.json({ carrito: await servicio.aplicarCupon(sesion.idUsuario, body.codigo) });
});

export const quitarCupon = manejador({}, async ({ sesion }, res) => {
  res.json({ carrito: await servicio.quitarCupon(sesion.idUsuario) });
});

export const fusionar = manejador({ headers: tokenObligatorio }, async ({ headers, sesion }, res) => {
  res.json({ carrito: await servicio.fusionar(sesion.idUsuario, headers['x-carrito-token']) });
});
