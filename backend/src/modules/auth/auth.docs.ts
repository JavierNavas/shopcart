import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './auth.controller.js';

const etiqueta = 'Autenticación';
const LIMITE = 'Límite de intentos por minuto e IP (`429 DEMASIADOS_INTENTOS`).';

export const operaciones: Operacion[] = [
  {
    metodo: 'post',
    ruta: '/auth/registro',
    etiqueta,
    resumen: 'Crear cuenta de cliente',
    descripcion: `Contraseña de 8 a 128 caracteres con mayúscula, minúscula y número. ${LIMITE}`,
    acceso: 'publico',
    controlador: controlador.registro,
    ejemplo: {
      correo: 'ana@example.com',
      contrasena: 'Segura123',
      nombres: 'Ana',
      apellidos: 'López',
      telefono: '55551234',
    },
    respuestas: {
      201: 'Cuenta creada: `{ usuario }`',
      409: 'El correo ya está registrado (`CORREO_EN_USO`)',
      429: 'Demasiados intentos',
    },
  },
  {
    metodo: 'post',
    ruta: '/auth/login',
    etiqueta,
    resumen: 'Iniciar sesión',
    descripcion: `Devuelve el access token (15 min) y deja la cookie \`rt\` para renovarlo. Al 4.º intento fallido la cuenta se bloquea 15 min. ${LIMITE}`,
    acceso: 'publico',
    controlador: controlador.login,
    ejemplo: { correo: 'admin@shopcart.gt', contrasena: 'Admin1234' },
    respuestas: {
      200: '`{ accessToken, expiraEn, usuario }`',
      401: 'Correo o contraseña incorrectos (`CREDENCIALES_INVALIDAS`)',
      423: 'Cuenta bloqueada temporalmente (`CUENTA_BLOQUEADA`)',
      429: 'Demasiados intentos',
    },
  },
  {
    metodo: 'post',
    ruta: '/auth/refresh',
    etiqueta,
    resumen: 'Renovar la sesión',
    descripcion: `Usa la cookie \`rt\` y la reemplaza por una nueva (rotación). Reutilizar una cookie vieja cierra todas las sesiones. ${LIMITE}`,
    acceso: 'publico',
    controlador: controlador.refresh,
    respuestas: {
      200: '`{ accessToken, expiraEn }`',
      401: 'Sesión inválida o reutilizada (`REFRESH_INVALIDO`, `REFRESH_REUSADO`)',
      429: 'Demasiados intentos',
    },
  },
  {
    metodo: 'post',
    ruta: '/auth/logout',
    etiqueta,
    resumen: 'Cerrar sesión',
    descripcion: 'Revoca la cookie `rt` y la borra.',
    acceso: 'publico',
    controlador: controlador.logout,
    respuestas: { 204: 'Sesión cerrada' },
  },
  {
    metodo: 'get',
    ruta: '/auth/yo',
    etiqueta,
    resumen: 'Datos del usuario de la sesión',
    acceso: 'sesion',
    controlador: controlador.yo,
    respuestas: { 200: '`{ usuario }`' },
  },
];
