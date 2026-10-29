import type { Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { usuarioDe } from '../middlewares/auth.js';
import { validate, type Esquemas } from '../middlewares/validate.js';
import type { UsuarioSesion } from '../types/express.js';

/** Datos ya validados, con el tipo que produce cada esquema zod. */
export type Validado<E extends Esquemas> = { [K in keyof E]: E[K] extends z.ZodType ? z.output<E[K]> : never };

export type Contexto<E extends Esquemas> = Validado<E> & {
  req: Request;
  /** Identidad de la sesión; responde 401 si la ruta no pasó por autenticar. */
  readonly sesion: UsuarioSesion;
};

/** Pasos que Express ejecuta (validar y atender), con los esquemas que valida. */
export type Controlador<E extends Esquemas = Esquemas> = RequestHandler[] & { readonly esquemas: E };

/**
 * Controlador con sus esquemas: valida body, query, params y cabeceras, y entrega los datos ya tipados.
 * Si un esquema cambia, TypeScript obliga a corregir el controlador (no hay conversiones con `as`).
 */
export function manejador<E extends Esquemas>(
  esquemas: E,
  fn: (ctx: Contexto<E>, res: Response) => Promise<void> | void,
): Controlador<E> {
  const pasos: RequestHandler[] = [
    validate(esquemas),
    async (req, res) => {
      const ctx: Contexto<E> = {
        ...(req.validado as Validado<E>),
        req,
        get sesion() {
          return usuarioDe(req);
        },
      };
      await fn(ctx, res);
    },
  ];
  // Los esquemas quedan a la vista: la documentación OpenAPI los lee de aquí, no de una copia.
  return Object.assign(pasos, { esquemas });
}
