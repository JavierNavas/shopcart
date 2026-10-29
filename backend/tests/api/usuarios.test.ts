import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { correoUnico, crearUsuarioDirecto, sufijo } from '../helpers/datos.js';

// Endpoints de administración de usuarios (contracts/api-auth.md, tabla "Administrador").

const app = crearApp();
const CONTRASENA = 'Interna123';
let idAdmin: number;
let auth: { Authorization: string };

beforeEach(async () => {
  ({ idUsuario: idAdmin } = await crearUsuarioDirecto(await conexionAdmin(), { rol: 'ADMIN' }));
  auth = { Authorization: `Bearer ${firmarAccessToken(idAdmin, 'ADMIN').accessToken}` };
});

function crear(datos: Partial<Record<'correo' | 'contrasena' | 'rol', string>> = {}) {
  return request(app)
    .post('/api/usuarios')
    .set(auth)
    .send({
      correo: correoUnico('op'),
      contrasena: CONTRASENA,
      nombres: 'Olga',
      apellidos: 'Ramírez',
      rol: 'OPERADOR',
      ...datos,
    });
}

describe('POST /api/usuarios', () => {
  it('FR-014: crea un operador y responde 201 sin datos sensibles', async () => {
    const correo = correoUnico('op');
    const res = await crear({ correo });
    expect(res.status).toBe(201);
    expect(res.body.usuario).toMatchObject({ idUsuario: expect.any(Number), correo, rol: 'OPERADOR', activo: true });
    expect(JSON.stringify(res.body)).not.toMatch(/hash|argon/i);
  });

  it('valida la contraseña, el rol y el correo repetido', async () => {
    expect((await crear({ contrasena: 'debil' })).status).toBe(400);
    expect((await crear({ rol: 'ROOT' })).status).toBe(400);
    const correo = correoUnico();
    await crear({ correo });
    const repetido = await crear({ correo });
    expect(repetido.status).toBe(409);
    expect(repetido.body.error.code).toBe('CORREO_EN_USO');
  });
});

describe('GET /api/usuarios', () => {
  it('lista paginada con filtros y orden', async () => {
    const etiqueta = `api${sufijo()}`;
    for (const n of [2, 1, 3]) await crear({ correo: `${etiqueta}.${n}@prueba.gt` });

    const res = await request(app)
      .get('/api/usuarios')
      .query({ busqueda: etiqueta, page: 1, pageSize: 2, sort: 'correo', order: 'asc' })
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 2, total: 3 });
    expect(res.body.items.map((u: { correo: string }) => u.correo)).toEqual([
      `${etiqueta}.1@prueba.gt`,
      `${etiqueta}.2@prueba.gt`,
    ]);
  });

  it('una página después de la última sigue informando el total', async () => {
    const etiqueta = `fin${sufijo()}`;
    await crear({ correo: `${etiqueta}.1@prueba.gt` });
    const res = await request(app).get('/api/usuarios').query({ busqueda: etiqueta, page: 3 }).set(auth);
    expect(res.body).toMatchObject({ items: [], page: 3, total: 1 });
  });

  it('rechaza un campo de orden fuera de la lista blanca', async () => {
    const res = await request(app).get('/api/usuarios').query({ sort: 'hashContrasena' }).set(auth);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDACION');
  });

  it('GET /api/usuarios/:id devuelve el detalle o 404', async () => {
    const { body } = await crear();
    const res = await request(app).get(`/api/usuarios/${body.usuario.idUsuario}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.usuario).toMatchObject({ idUsuario: body.usuario.idUsuario, intentosFallidos: 0 });
    expect((await request(app).get('/api/usuarios/2000000000').set(auth)).status).toBe(404);
    expect((await request(app).get('/api/usuarios/abc').set(auth)).status).toBe(400);
    expect((await request(app).get('/api/usuarios/99999999999').set(auth)).status).toBe(400);
  });

  it('una página fuera de rango es 400, no 500', async () => {
    const res = await request(app).get('/api/usuarios').query({ page: 2147483647 }).set(auth);
    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/usuarios/:id/estado', () => {
  it('SC-006: un usuario desactivado no puede iniciar sesión ni renovar la sesión', async () => {
    const correo = correoUnico('op');
    const { body } = await crear({ correo });
    const login = await request(app).post('/api/auth/login').send({ correo, contrasena: CONTRASENA });
    expect(login.status).toBe(200);
    const cookie = ([] as string[]).concat(login.headers['set-cookie'] ?? [])[0]?.split(';')[0] ?? '';

    const res = await request(app)
      .patch(`/api/usuarios/${body.usuario.idUsuario}/estado`)
      .set(auth)
      .send({ activo: false });
    expect(res.status).toBe(200);
    expect(res.body.usuario.activo).toBe(false);

    expect((await request(app).post('/api/auth/login').send({ correo, contrasena: CONTRASENA })).status).toBe(401);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });

  it('FR-016: no permite desactivarse siendo el último ADMIN activo', async () => {
    const admin = await conexionAdmin();
    await admin.request().input('id', idAdmin).query(`
      UPDATE u SET Activo = 0 FROM dbo.Usuarios AS u JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
      WHERE r.Codigo = 'ADMIN' AND u.IDUsuario <> @id;`);
    const res = await request(app).patch(`/api/usuarios/${idAdmin}/estado`).set(auth).send({ activo: false });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ULTIMO_ADMIN');
  });

  it('valida el body', async () => {
    const res = await request(app).patch(`/api/usuarios/${idAdmin}/estado`).set(auth).send({ activo: 'no' });
    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/usuarios/:id/rol', () => {
  it('cambia el rol', async () => {
    const { body } = await crear({ rol: 'CLIENTE' });
    const res = await request(app)
      .patch(`/api/usuarios/${body.usuario.idUsuario}/rol`)
      .set(auth)
      .send({ rol: 'OPERADOR' });
    expect(res.status).toBe(200);
    expect(res.body.usuario.rol).toBe('OPERADOR');
  });

  it('404 si no existe', async () => {
    const res = await request(app).patch('/api/usuarios/2000000000/rol').set(auth).send({ rol: 'OPERADOR' });
    expect(res.status).toBe(404);
  });
});
