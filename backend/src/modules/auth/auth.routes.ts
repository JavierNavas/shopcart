import { Router } from 'express';
import { autenticar } from '../../middlewares/auth.js';
import { limitarAutenticacion } from '../../middlewares/rateLimit.js';
import { validate } from '../../middlewares/validate.js';
import * as controlador from './auth.controller.js';
import { loginBody, registroBody } from './auth.schemas.js';

export function crearRutasAuth(limitePorMinuto: number): Router {
  const rutas = Router();
  // Un contador por ruta: los refresh silenciosos no consumen los intentos de login.
  rutas.post('/registro', limitarAutenticacion(limitePorMinuto), validate({ body: registroBody }), controlador.registro);
  rutas.post('/login', limitarAutenticacion(limitePorMinuto), validate({ body: loginBody }), controlador.login);
  rutas.post('/refresh', limitarAutenticacion(limitePorMinuto), controlador.refresh);
  rutas.post('/logout', controlador.logout);
  rutas.get('/yo', autenticar, controlador.yo);

  return rutas;
}
