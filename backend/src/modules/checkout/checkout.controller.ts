import { idParams } from '../../http/esquemas.js';
import { manejador } from '../../http/manejador.js';
import { iniciarBody, pagarBody, pagarHeaders } from './checkout.schemas.js';
import * as servicio from './checkout.service.js';

// El cliente sale de la sesión; un checkout de otro cliente no existe para él (404).

export const iniciar = manejador({ body: iniciarBody }, async ({ body, sesion }, res) => {
  res.status(201).json({ checkout: await servicio.iniciar(sesion.idUsuario, body.idDireccion) });
});

export const obtener = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json({ checkout: await servicio.obtener(sesion.idUsuario, params.id) });
});

export const cancelar = manejador({ params: idParams }, async ({ params, sesion }, res) => {
  res.json({ checkout: await servicio.cancelar(sesion.idUsuario, params.id) });
});

export const pagar = manejador(
  { params: idParams, headers: pagarHeaders, body: pagarBody },
  async ({ params, headers, body, sesion }, res) => {
    const { pedido, repetido } = await servicio.pagar(sesion.idUsuario, params.id, headers['idempotency-key'], body);
    // 201 la primera vez; 200 cuando la clave ya tenía resultado (mismo pedido, sin otro cobro).
    res.status(repetido ? 200 : 201).setHeader('Idempotent-Replayed', String(repetido));
    res.json({ pedido });
  },
);
