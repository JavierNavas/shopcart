import type { Express } from 'express';
import request from 'supertest';
import { expect } from 'vitest';

type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * RF-01-AC1: el usuario A pide un recurso que pertenece a B.
 * Debe responder 404 (no 403, para no revelar que existe) y el recurso de B no debe cambiar.
 * `leerRecursoDeB` consulta el recurso con la conexión sa antes y después de la petición.
 */
export async function probarIdor(opciones: {
  app: Express;
  metodo: Metodo;
  rutaRecursoDeB: string;
  tokenDeA: string;
  body?: object;
  leerRecursoDeB: () => Promise<unknown>;
}): Promise<void> {
  const antes = await opciones.leerRecursoDeB();
  const res = await request(opciones.app)
    [opciones.metodo](opciones.rutaRecursoDeB)
    .set('Authorization', `Bearer ${opciones.tokenDeA}`)
    .send(opciones.body);

  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('NO_ENCONTRADO');
  expect(await opciones.leerRecursoDeB()).toEqual(antes);
}
