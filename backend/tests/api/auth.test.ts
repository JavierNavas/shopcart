import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { correoUnico } from '../helpers/datos.js';

// Endpoints de contracts/api-auth.md contra la base de pruebas real.

const app = crearApp();
const CONTRASENA = 'Segura123';

function cookieRt(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const rt = cookies.find((c) => c.startsWith('rt='));
  if (!rt) throw new Error('la respuesta no trae la cookie rt');
  return rt;
}

const valorCookie = (cookie: string) => cookie.split(';')[0] ?? '';

async function registrar(correo = correoUnico(), contrasena = CONTRASENA) {
  return request(app).post('/api/auth/registro').send({ correo, contrasena, nombres: 'Ana', apellidos: 'Pérez' });
}

async function login(correo: string, contrasena = CONTRASENA) {
  return request(app).post('/api/auth/login').send({ correo, contrasena });
}

async function clienteConSesion() {
  const correo = correoUnico();
  await registrar(correo);
  const res = await login(correo);
  return { correo, accessToken: res.body.accessToken as string, cookie: valorCookie(cookieRt(res)) };
}

describe('POST /api/auth/registro', () => {
  it('RF-01: registra un cliente y responde 201', async () => {
    const correo = correoUnico();
    const res = await registrar(correo.toUpperCase());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      usuario: { idUsuario: expect.any(Number), correo, nombres: 'Ana', apellidos: 'Pérez', rol: 'CLIENTE' },
    });
  });

  it.each([
    ['Corta1', '8 caracteres'],
    ['sinmayuscula1', 'mayúscula'],
    ['SINMINUSCULA1', 'minúscula'],
    ['SinNumeros', 'número'],
  ])('FR-001: rechaza la contraseña "%s" indicando que falta %s', async (contrasena, regla) => {
    const res = await registrar(correoUnico(), contrasena);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDACION');
    expect(JSON.stringify(res.body.error.details)).toContain(regla);
  });

  it('rechaza un correo inválido', async () => {
    const res = await registrar('no-es-correo');
    expect(res.status).toBe(400);
  });

  it('responde 409 si el correo ya está registrado', async () => {
    const correo = correoUnico();
    await registrar(correo);
    const res = await registrar(correo);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CORREO_EN_USO');
  });

  it('FR-011: ignora un rol enviado en el body (siempre crea CLIENTE)', async () => {
    const res = await request(app)
      .post('/api/auth/registro')
      .send({ correo: correoUnico(), contrasena: CONTRASENA, nombres: 'Ana', apellidos: 'Pérez', rol: 'ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.usuario.rol).toBe('CLIENTE');
  });
});

describe('POST /api/auth/login', () => {
  it('FR-003: entrega access token y refresh token en cookie segura', async () => {
    const correo = correoUnico();
    await registrar(correo);
    const res = await login(correo);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      accessToken: expect.any(String),
      expiraEn: expect.any(String),
      usuario: expect.objectContaining({ correo, rol: 'CLIENTE' }),
    });
    const cookie = cookieRt(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/auth/i);

    const minutos = (new Date(res.body.expiraEn as string).getTime() - Date.now()) / 60_000;
    expect(minutos).toBeGreaterThan(14);
    expect(minutos).toBeLessThanOrEqual(15);
  });

  it('COOKIE_SECURE=false deja usar la cookie por http local, sin perder HttpOnly ni SameSite', async () => {
    const correo = correoUnico();
    await registrar(correo);
    const original = env.COOKIE_SECURE;
    env.COOKIE_SECURE = false;
    try {
      const cookie = cookieRt(await login(correo));

      expect(cookie).not.toMatch(/Secure/i);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
    } finally {
      env.COOKIE_SECURE = original;
    }
  });

  it('FR-007: correo inexistente y contraseña incorrecta dan la misma respuesta', async () => {
    const correo = correoUnico();
    await registrar(correo);
    const inexistente = await login(correoUnico());
    const incorrecta = await login(correo, 'Otra1234');
    expect(inexistente.status).toBe(401);
    expect(incorrecta.status).toBe(401);
    // Solo cambia el identificador de la petición.
    expect({ ...inexistente.body.error, requestId: 'x' }).toEqual({ ...incorrecta.body.error, requestId: 'x' });
    expect(incorrecta.body.error.code).toBe('CREDENCIALES_INVALIDAS');
  });

  it('FR-008a: al 4.º intento fallido la cuenta se bloquea (423), aunque luego llegue la contraseña correcta', async () => {
    const correo = correoUnico();
    await registrar(correo);
    for (let i = 0; i < 3; i++) expect((await login(correo, 'Mala1234')).status).toBe(401);
    const cuarto = await login(correo, 'Mala1234');
    expect(cuarto.status).toBe(423);
    expect(cuarto.body.error.code).toBe('CUENTA_BLOQUEADA');
    expect(cuarto.body.error.details[0].bloqueadoHasta).toEqual(expect.any(String));

    const correcta = await login(correo);
    expect(correcta.status).toBe(423);
  });

  it('FR-008: limita los intentos por IP y responde 429', async () => {
    const limitada = crearApp({ limiteAuthPorMinuto: 3 });
    const correo = correoUnico();
    for (let i = 0; i < 3; i++) {
      await request(limitada).post('/api/auth/login').send({ correo, contrasena: CONTRASENA });
    }
    const res = await request(limitada).post('/api/auth/login').send({ correo, contrasena: CONTRASENA });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('DEMASIADOS_INTENTOS');
  });
});

describe('POST /api/auth/refresh', () => {
  it('FR-004: entrega un access token nuevo y rota la cookie', async () => {
    const { cookie } = await clienteConSesion();
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(valorCookie(cookieRt(res))).not.toBe(cookie);
  });

  it('FR-005: reusar la cookie anterior cierra la sesión completa', async () => {
    const { cookie: vieja } = await clienteConSesion();
    const rotada = await request(app).post('/api/auth/refresh').set('Cookie', vieja);
    const nueva = valorCookie(cookieRt(rotada));

    const reuso = await request(app).post('/api/auth/refresh').set('Cookie', vieja);
    expect(reuso.status).toBe(401);
    expect(reuso.body.error.code).toBe('REFRESH_REUSADO');

    const conNueva = await request(app).post('/api/auth/refresh').set('Cookie', nueva);
    expect(conNueva.status).toBe(401);
  });

  it('sin cookie responde 401', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_INVALIDO');
  });
});

describe('POST /api/auth/logout', () => {
  it('FR-006: responde 204, borra la cookie y el refresh ya no sirve', async () => {
    const { cookie } = await clienteConSesion();
    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(res.status).toBe(204);
    expect(cookieRt(res)).toMatch(/rt=;/);

    const despues = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(despues.status).toBe(401);
  });

  it('sin cookie también responde 204', async () => {
    expect((await request(app).post('/api/auth/logout')).status).toBe(204);
  });
});

describe('GET /api/auth/yo', () => {
  it('devuelve el perfil del usuario del token', async () => {
    const { correo, accessToken } = await clienteConSesion();
    const res = await request(app).get('/api/auth/yo').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.usuario).toMatchObject({ correo, rol: 'CLIENTE' });
  });

  it('RF-01-AC2: un token expirado responde 401 TOKEN_EXPIRADO', async () => {
    const vencido = jwt.sign(
      { sub: '1', rol: 'CLIENTE', exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_ACCESS_SECRET ?? '',
    );
    const res = await request(app).get('/api/auth/yo').set('Authorization', `Bearer ${vencido}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRADO');
  });

  it('sin token responde 401', async () => {
    const res = await request(app).get('/api/auth/yo');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALIDO');
  });
});
