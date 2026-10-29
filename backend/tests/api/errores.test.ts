import { Writable } from 'node:stream';
import { Router } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { AppError } from '../../src/errors/AppError.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { autenticar } from '../../src/middlewares/auth.js';
import { crearLogger } from '../../src/logger.js';

// Manejo central de errores: un solo lugar arma la respuesta y escribe una entrada de log detallada.

let lineas: Record<string, unknown>[] = [];
const destino = new Writable({
  write(trozo, _codificacion, listo) {
    for (const linea of String(trozo).split('\n').filter(Boolean)) lineas.push(JSON.parse(linea));
    listo();
  },
});
const logger = crearLogger(destino);

const pruebas = Router();
pruebas.get('/falla', () => {
  throw new Error('detalle interno que no debe salir');
});
pruebas.get('/negocio', () => {
  throw new AppError('CORREO_EN_USO', 409, 'El correo ya está registrado');
});
pruebas.get('/sql', () => {
  throw Object.assign(new Error("Invalid object name 'dbo.NoExiste'"), { name: 'RequestError', number: 208 });
});
pruebas.get('/con-sesion', autenticar, () => {
  throw new AppError('EXISTENCIA_INSUFICIENTE', 422, 'Sin existencia');
});

const app = crearApp({ rutasExtra: pruebas, logger });
const errores = () => lineas.filter((l) => l.msg === 'error en la petición');

beforeEach(() => {
  lineas = [];
});

describe('identificador de petición', () => {
  it('toda respuesta trae X-Request-Id y el error lo repite en el cuerpo', async () => {
    const res = await request(app).get('/api/negocio');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
    expect((await request(app).get('/api/salud')).headers['x-request-id']).toBeDefined();
  });

  it('respeta un X-Request-Id válido del cliente y reemplaza uno inválido', async () => {
    const propio = await request(app).get('/api/negocio').set('X-Request-Id', 'front-123_abc');
    expect(propio.headers['x-request-id']).toBe('front-123_abc');
    const raro = await request(app).get('/api/negocio').set('X-Request-Id', 'x"<script>'.repeat(10));
    expect(raro.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('log de errores', () => {
  it('un error de negocio queda como warn con fecha, ruta, estado, código y tipo', async () => {
    const res = await request(app).get('/api/negocio?x=1');
    const [entrada] = errores();
    expect(entrada).toMatchObject({
      nivel: 'warn',
      requestId: res.headers['x-request-id'],
      metodo: 'GET',
      ruta: '/api/negocio',
      estado: 409,
      codigo: 'CORREO_EN_USO',
      tipo: 'NEGOCIO',
      mensaje: 'El correo ya está registrado',
      duracionMs: expect.any(Number),
    });
    expect(new Date(entrada?.fecha as string).toISOString()).toBe(entrada?.fecha);
    expect(entrada).not.toHaveProperty('stack');
  });

  it('un error no controlado queda como error con stack, sin exponerlo al cliente', async () => {
    const res = await request(app).get('/api/falla');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
    expect(errores()[0]).toMatchObject({
      nivel: 'error',
      estado: 500,
      codigo: 'ERROR_INTERNO',
      tipo: 'INTERNO',
      mensaje: 'detalle interno que no debe salir',
      stack: expect.stringContaining('Error'),
    });
  });

  it('un error de SQL Server que no es de negocio guarda su número', async () => {
    const res = await request(app).get('/api/sql');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('NoExiste');
    expect(errores()[0]).toMatchObject({
      nivel: 'error',
      tipo: 'BASE_DE_DATOS',
      sqlNumero: 208,
      codigo: 'ERROR_INTERNO',
    });
  });

  it('un error de validación guarda qué campos fallaron', async () => {
    await request(app).get('/api/catalogo/productos').query({ pageSize: 500 });
    expect(errores()[0]).toMatchObject({
      nivel: 'warn',
      estado: 400,
      tipo: 'VALIDACION',
      detalles: [expect.objectContaining({ campo: 'query.pageSize' })],
    });
  });

  it('JSON mal formado y ruta inexistente también pasan por el mismo log', async () => {
    await request(app).post('/api/salud').set('Content-Type', 'application/json').send('{"x":');
    await request(app).get('/api/no-existe');
    expect(errores().map((e) => [e.estado, e.tipo])).toEqual([
      [400, 'VALIDACION'],
      [404, 'NEGOCIO'],
    ]);
  });

  it('registra quién hizo la petición y nunca el token ni la contraseña', async () => {
    const { accessToken } = firmarAccessToken(987, 'OPERADOR');
    await request(app).get('/api/con-sesion').set('Authorization', `Bearer ${accessToken}`);
    expect(errores()[0]).toMatchObject({ usuario: { idUsuario: 987, rol: 'OPERADOR' }, estado: 422 });

    await request(app).post('/api/auth/login').send({ correo: 'nadie@x.com', contrasena: 'SuperSecreta#123' });
    const todo = JSON.stringify(lineas);
    expect(todo).not.toContain(accessToken);
    expect(todo).not.toContain('SuperSecreta#123');
  });
});
