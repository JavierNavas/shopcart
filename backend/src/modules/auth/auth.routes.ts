import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { limitarAutenticacion } from '../../middlewares/rateLimit.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './auth.controller.js';
import { loginBody, registroBody } from './auth.schemas.js';

export function crearRutasAuth(limitePorMinuto: number): Router {
  const rutas = Router();
  const limitar = limitarAutenticacion(limitePorMinuto);

  rutas.post('/registro', limitar, validate({ body: registroBody }), controlador.registro);
  rutas.post('/login', limitar, validate({ body: loginBody }), controlador.login);
  rutas.post('/refresh', limitar, controlador.refresh);
  rutas.post('/logout', controlador.logout);
  rutas.get('/yo', autenticar, controlador.yo);

  return rutas;
}
