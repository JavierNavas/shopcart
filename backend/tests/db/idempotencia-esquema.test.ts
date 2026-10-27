import { randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin, esperarErrorSql } from '../helpers/db.js';
import { crearUsuarioDirecto } from '../helpers/datos.js';
import { crearPedido, insertar } from '../helpers/escenario.js';

// La base de datos garantiza "una clave = una transacción por cliente" (FR-019, FR-020, FR-023).

const DUPLICADO = [2627, 2601];
const CHECK_O_FK = 547;

let admin: sql.ConnectionPool;
let idPedido: number;

beforeAll(async () => {
  admin = await conexionAdmin();
  ({ idPedido } = await crearPedido(admin));
});

function clave(idUsuario: number, valores: Record<string, unknown> = {}) {
  return {
    IDUsuario: idUsuario,
    Operacion: 'PEDIDO_PAGAR',
    Clave: randomUUID(),
    HashSolicitud: randomBytes(32),
    Estado: 'Completada',
    IDPedido: idPedido,
    ExpiraEn: new Date(Date.now() + 24 * 3_600_000),
    ...valores,
  };
}

describe('US4: restricciones de las claves de idempotencia', () => {
  it('FR-019: la misma clave en dos clientes distintos son transacciones independientes', async () => {
    const a = await crearUsuarioDirecto(admin);
    const b = await crearUsuarioDirecto(admin);
    const compartida = randomUUID();
    await insertar(admin, 'ClavesIdempotencia', clave(a.idUsuario, { Clave: compartida }));
    await insertar(admin, 'ClavesIdempotencia', clave(b.idUsuario, { Clave: compartida }));
  });

  it('FR-019: la misma clave del mismo cliente y operación se rechaza', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const repetida = clave(idUsuario);
    await insertar(admin, 'ClavesIdempotencia', repetida);
    await esperarErrorSql(insertar(admin, 'ClavesIdempotencia', repetida), DUPLICADO);
  });

  it('FR-019: la misma clave en otra operación es otra transacción', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const original = clave(idUsuario);
    await insertar(admin, 'ClavesIdempotencia', original);
    await insertar(admin, 'ClavesIdempotencia', { ...original, Operacion: 'CHECKOUT_INICIAR' });
  });

  it('FR-023 / SC-004: 10 registros simultáneos de la misma clave → exactamente 1 gana', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const misma = clave(idUsuario);
    const resultados = await Promise.allSettled(
      Array.from({ length: 10 }, () => insertar(admin, 'ClavesIdempotencia', misma)),
    );
    const exitos = resultados.filter((r) => r.status === 'fulfilled');
    const fallos = resultados.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(exitos).toHaveLength(1);
    expect(fallos).toHaveLength(9);
    for (const fallo of fallos) {
      expect(DUPLICADO).toContain((fallo.reason as { number?: number }).number);
    }
  });

  it('FR-020: una clave completada debe apuntar a su resultado', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await esperarErrorSql(
      insertar(admin, 'ClavesIdempotencia', clave(idUsuario, { IDPedido: null })),
      CHECK_O_FK,
    );
  });

  it('FR-020: una clave fallida debe guardar su código de error', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await esperarErrorSql(
      insertar(admin, 'ClavesIdempotencia', clave(idUsuario, { Estado: 'Fallida', IDPedido: null })),
      CHECK_O_FK,
    );
    await insertar(
      admin,
      'ClavesIdempotencia',
      clave(idUsuario, { Estado: 'Fallida', IDPedido: null, CodigoError: 'STOCK_INSUFICIENTE' }),
    );
  });

  it('FR-020: solo se aceptan las operaciones definidas', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await esperarErrorSql(insertar(admin, 'ClavesIdempotencia', clave(idUsuario, { Operacion: 'OTRA' })), CHECK_O_FK);
  });

  it('FR-020: la huella de la solicitud es un SHA-256 de 32 bytes', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await esperarErrorSql(
      insertar(admin, 'ClavesIdempotencia', clave(idUsuario, { HashSolicitud: randomBytes(16) })),
      CHECK_O_FK,
    );
  });
});
