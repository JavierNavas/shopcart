import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { conexionAdmin } from '../helpers/db.js';
import { crearUsuarioDirecto, type CodigoRol } from '../helpers/datos.js';

// US2: control de acceso por rol y la identidad sale solo del token.

const app = crearApp();
const tokens = {} as Record<CodigoRol, { token: string; idUsuario: number; correo: string }>;

beforeAll(async () => {
  const admin = await conexionAdmin();
  for (const rol of ['CLIENTE', 'OPERADOR', 'ADMIN'] as const) {
    const usuario = await crearUsuarioDirecto(admin, { rol });
    tokens[rol] = { ...usuario, token: firmarAccessToken(usuario.idUsuario, rol).accessToken };
  }
});

const conToken = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('autenticación requerida', () => {
  it('RF-01-AC2: sin token responde 401', async () => {
    const res = await request(app).get('/api/usuarios');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALIDO');
  });

  it('rechaza un token firmado con otro secreto', async () => {
    const falso = jwt.sign({ rol: 'ADMIN' }, 'otro-secreto-de-al-menos-32-caracteres!!', {
      subject: String(tokens.ADMIN.idUsuario),
      expiresIn: '5m',
    });
    const res = await request(app).get('/api/usuarios').set(conToken(falso));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALIDO');
  });

  it('rechaza un token con algoritmo none', async () => {
    const sinFirma = jwt.sign({ rol: 'ADMIN', sub: String(tokens.ADMIN.idUsuario) }, '', { algorithm: 'none' });
    const res = await request(app).get('/api/usuarios').set(conToken(sinFirma));
    expect(res.status).toBe(401);
  });
});

describe('FR-013: autorización por rol', () => {
  it.each(['CLIENTE', 'OPERADOR'] as const)('%s en GET /api/usuarios → 403', async (rol) => {
    const res = await request(app).get('/api/usuarios').set(conToken(tokens[rol].token));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PERMISO_DENEGADO');
  });

  it('ADMIN en GET /api/usuarios → 200', async () => {
    const res = await request(app).get('/api/usuarios').set(conToken(tokens.ADMIN.token));
    expect(res.status).toBe(200);
  });
});

describe('FR-011: la identidad sale del token', () => {
  it('ignora idUsuario en la query', async () => {
    const res = await request(app)
      .get(`/api/auth/yo?idUsuario=${tokens.ADMIN.idUsuario}`)
      .set(conToken(tokens.CLIENTE.token));
    expect(res.status).toBe(200);
    expect(res.body.usuario.idUsuario).toBe(tokens.CLIENTE.idUsuario);
    expect(res.body.usuario.rol).toBe('CLIENTE');
  });

  it('ignora idUsuario en el body', async () => {
    const res = await request(app)
      .get('/api/auth/yo')
      .set(conToken(tokens.CLIENTE.token))
      .send({ idUsuario: tokens.ADMIN.idUsuario });
    expect(res.status).toBe(200);
    expect(res.body.usuario.correo).toBe(tokens.CLIENTE.correo);
  });
});
