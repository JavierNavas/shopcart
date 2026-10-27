import 'express';

export type CodigoRol = 'CLIENTE' | 'OPERADOR' | 'ADMIN';

export interface UsuarioSesion {
  idUsuario: number;
  rol: CodigoRol;
}

declare module 'express-serve-static-core' {
  interface Request {
    /** Datos ya validados por el middleware validate. */
    validado?: Record<string, unknown>;
    /** Identidad tomada del access token (nunca del body, query ni ruta). */
    usuario?: UsuarioSesion;
  }
}
