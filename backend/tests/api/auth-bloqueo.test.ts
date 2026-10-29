import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../src/app.js';
import { correoUnico } from '../helpers/datos.js';

// Simula la carrera de varios logins a la vez: la lectura de credenciales llega antes de que otra petición
// bloquee la cuenta, así que el bloqueo lo detecta la base al registrar el resultado. Solo la primera
// lectura de cada login llega desactualizada.
const lectura = vi.hoisted(() => ({ desactualizadas: 0 }));

vi.mock('../../src/modules/auth/auth.repository.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/modules/auth/auth.repository.js')>();
  return {
    ...original,
    obtenerCredenciales: async (correo: string) => {
      const fila = await original.obtenerCredenciales(correo);
      if (!fila || lectura.desactualizadas === 0) return fila;
      lectura.desactualizadas--;
      return { ...fila, BloqueadoHasta: null };
    },
  };
});

const app = crearApp();
const CONTRASENA = 'Segura123';
const login = (correo: string, contrasena: string) => request(app).post('/api/auth/login').send({ correo, contrasena });

describe('POST /api/auth/login con la cuenta bloqueada por otra petición simultánea', () => {
  it('FR-008a: la contraseña correcta y una incorrecta reciben el mismo 423 (no revela cuál acertó)', async () => {
    const correo = correoUnico();
    await request(app)
      .post('/api/auth/registro')
      .send({ correo, contrasena: CONTRASENA, nombres: 'Ana', apellidos: 'Pérez' });
    for (let i = 0; i < 4; i++) await login(correo, 'Mala1234');

    lectura.desactualizadas = 1;
    const correcta = await login(correo, CONTRASENA);
    lectura.desactualizadas = 1;
    const incorrecta = await login(correo, 'Mala1234');

    expect(correcta.status).toBe(423);
    expect(incorrecta.status).toBe(423);
    expect(correcta.body.error.details?.[0]?.bloqueadoHasta).toEqual(expect.any(String));
    expect({ ...correcta.body.error, requestId: 'x' }).toEqual({ ...incorrecta.body.error, requestId: 'x' });
  });
});
