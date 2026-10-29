import { readdirSync, readFileSync } from 'node:fs';
import { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { traducirErrorSql } from '../../src/db/sqlErrors.js';
import { DEFENSAS_DE_LA_BASE, ESTADO_POR_CODIGO } from '../../src/errors/codigos.js';
import { AppError } from '../../src/errors/AppError.js';

// Rutas solo de prueba para provocar errores y ver cómo responde el manejador central.
const pruebas = Router();
pruebas.get('/falla', () => {
  throw new Error('detalle interno que no debe salir');
});
pruebas.get('/negocio', () => {
  throw new AppError('CORREO_EN_USO', 409, 'El correo ya está registrado');
});

const app = crearApp({ rutasExtra: pruebas });
const ORIGEN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

describe('infraestructura del API', () => {
  it('GET /api/salud responde 200', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ estado: 'ok' });
  });

  it('una ruta inexistente responde 404 con el formato de error', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NO_ENCONTRADO', message: expect.any(String), details: [], requestId: expect.any(String) },
    });
  });

  it('un error de negocio usa su código y estado HTTP', async () => {
    const res = await request(app).get('/api/negocio');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CORREO_EN_USO');
  });

  it('un error no controlado responde 500 sin exponer detalles internos', async () => {
    const res = await request(app).get('/api/falla');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('ERROR_INTERNO');
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });

  it('JSON mal formado responde 400', async () => {
    const res = await request(app).post('/api/salud').set('Content-Type', 'application/json').send('{"x":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDACION');
  });

  it('envía cabeceras de seguridad (helmet) y no revela el framework', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CORS solo permite el origen del frontend', async () => {
    const permitido = await request(app).get('/api/salud').set('Origin', ORIGEN);
    expect(permitido.headers['access-control-allow-origin']).toBe(ORIGEN);
    expect(permitido.headers['access-control-allow-credentials']).toBe('true');

    const ajeno = await request(app).get('/api/salud').set('Origin', 'https://sitio-malicioso.example');
    expect(ajeno.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('traducción de errores de SQL Server', () => {
  it.each([
    [50101, 'CORREO_EN_USO|El correo ya está registrado', 409, 'CORREO_EN_USO'],
    [50103, 'CUENTA_BLOQUEADA|Bloqueada', 423, 'CUENTA_BLOQUEADA'],
    [50111, 'REFRESH_REUSADO|Sesión cerrada', 401, 'REFRESH_REUSADO'],
    [50201, 'ULTIMO_ADMIN|No', 422, 'ULTIMO_ADMIN'],
    [50003, 'PERMISO_DENEGADO|No', 403, 'PERMISO_DENEGADO'],
    [50004, 'NO_ENCONTRADO|No', 404, 'NO_ENCONTRADO'],
    // Error interno pasajero (por ejemplo, el carrito ocupado): se puede reintentar, no es un dato inválido.
    [50000, 'ERROR_INTERNO|El carrito está ocupado, intente de nuevo', 503, 'ERROR_INTERNO'],
  ])('error %i se traduce a HTTP %i', (number, message, estado, codigo) => {
    const traducido = traducirErrorSql({ number, message });
    expect(traducido).toBeInstanceOf(AppError);
    expect(traducido?.estado).toBe(estado);
    expect(traducido?.codigo).toBe(codigo);
    expect(traducido?.message).toBe(message.split('|')[1]);
  });

  it('un error de SQL que no es de negocio no se traduce', () => {
    expect(traducirErrorSql({ number: 208, message: "Invalid object name 'x'" })).toBeUndefined();
  });

  it('las defensas de la base (triggers) se tratan como error del servidor, sin publicar su mensaje', () => {
    expect(traducirErrorSql({ number: 50401, message: 'MOVIMIENTO_INVALIDO|El signo no coincide' })).toBeUndefined();
    expect(traducirErrorSql({ number: 50901, message: 'BITACORA_INMUTABLE|No se modifica' })).toBeUndefined();
  });

  it('un código de negocio que el API no conoce no se adivina: queda como error del servidor', () => {
    expect(traducirErrorSql({ number: 50999, message: 'CODIGO_DESCONOCIDO|Algo' })).toBeUndefined();
  });

  it('todo código que lanzan los scripts de la base tiene su estado HTTP', () => {
    const dir = new URL('../../../database/scripts/', import.meta.url);
    const codigos = new Set(
      readdirSync(dir)
        .filter((f) => f.endsWith('.sql'))
        // 'CODIGO|mensaje' literal, y los problemas de cupón que FU_Carrito_ErrorCupon arma como @Problema + '|'.
        .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/N?'([A-Z][A-Z_]+)\||'(CUPON_[A-Z_]+)'/g)])
        .map((m) => m[1] ?? m[2] ?? ''),
    );
    expect(codigos.size).toBeGreaterThan(30);
    expect([...codigos].filter((c) => !(c in ESTADO_POR_CODIGO) && !DEFENSAS_DE_LA_BASE.includes(c))).toEqual([]);
  });
});
