import { beforeAll, describe, expect, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin, esperarErrorSql } from '../helpers/db.js';
import { correoUnico, crearUsuarioDirecto, hashFalso, sufijo } from '../helpers/datos.js';
import {
  actualizar,
  crearPedido,
  crearVariante,
  idCatalogo,
  insertar,
} from '../helpers/escenario.js';

// La base de datos protege sus reglas aunque alguien se salte la aplicación (SC-003).
// 547 = violación de CHECK o FK · 2627 = UNIQUE constraint · 2601 = índice único.

const CHECK_O_FK = 547;
const DUPLICADO = [2627, 2601];

let admin: sql.ConnectionPool;

beforeAll(async () => {
  admin = await conexionAdmin();
});

describe('FR-027: usuarios', () => {
  it('rechaza un correo repetido aunque cambien las mayúsculas', async () => {
    const correo = correoUnico();
    await crearUsuarioDirecto(admin, { correo });
    await esperarErrorSql(crearUsuarioDirecto(admin, { correo: correo.toUpperCase() }), [...DUPLICADO, CHECK_O_FK]);
  });

  it('rechaza un correo sin normalizar (espacios o mayúsculas)', async () => {
    await esperarErrorSql(crearUsuarioDirecto(admin, { correo: ` Ana.${sufijo()}@Mail.com` }), CHECK_O_FK);
  });

  it('rechaza un correo sin formato válido', async () => {
    await esperarErrorSql(crearUsuarioDirecto(admin, { correo: `sin-arroba-${sufijo()}` }), CHECK_O_FK);
  });
});

describe('FR-027: variantes y existencias', () => {
  it('rechaza existencia física negativa', async () => {
    await esperarErrorSql(crearVariante(admin, { ExistenciaFisica: -1 }), CHECK_O_FK);
  });

  it('rechaza reservada mayor que la física', async () => {
    await esperarErrorSql(crearVariante(admin, { ExistenciaFisica: 2, ExistenciaReservada: 3 }), CHECK_O_FK);
  });

  it('rechaza precio cero', async () => {
    await esperarErrorSql(crearVariante(admin, { Precio: 0 }), CHECK_O_FK);
  });

  it('rechaza un SKU duplicado', async () => {
    const { sku } = await crearVariante(admin);
    await esperarErrorSql(crearVariante(admin, { SKU: sku }), DUPLICADO);
  });

  it('rechaza un SKU con espacios o minúsculas', async () => {
    await esperarErrorSql(crearVariante(admin, { SKU: `sku ${sufijo()}` }), CHECK_O_FK);
  });

  it('rechaza asignar a una variante un valor que pertenece a otro atributo', async () => {
    const { idVariante } = await crearVariante(admin);
    const idTalla = await insertar(admin, 'Atributos', { Nombre: `Talla ${sufijo()}` });
    const idColor = await insertar(admin, 'Atributos', { Nombre: `Color ${sufijo()}` });
    const idRojo = await insertar(admin, 'AtributoValores', { IDAtributo: idColor, Valor: 'Rojo' });
    await esperarErrorSql(
      insertar(admin, 'VarianteAtributos', { IDVariante: idVariante, IDAtributo: idTalla, IDAtributoValor: idRojo }),
      CHECK_O_FK,
    );
  });
});

describe('FR-027: cupones', () => {
  const base = () => ({
    Codigo: `CUP${sufijo().toUpperCase()}`,
    Tipo: 'PORCENTAJE',
    Valor: 10,
    VigenteDesde: new Date('2026-01-01'),
    VigenteHasta: new Date('2026-12-31'),
  });

  it('acepta un cupón válido', async () => {
    expect(await insertar(admin, 'Cupones', base())).toBeGreaterThan(0);
  });

  it('rechaza un tipo distinto de PORCENTAJE o MONTO', async () => {
    await esperarErrorSql(insertar(admin, 'Cupones', { ...base(), Tipo: 'OTRO' }), CHECK_O_FK);
  });

  it('rechaza un porcentaje mayor a 100', async () => {
    await esperarErrorSql(insertar(admin, 'Cupones', { ...base(), Valor: 101 }), CHECK_O_FK);
  });

  it('rechaza una vigencia que termina antes de empezar', async () => {
    await esperarErrorSql(
      insertar(admin, 'Cupones', { ...base(), VigenteHasta: new Date('2025-12-31') }),
      CHECK_O_FK,
    );
  });

  it('rechaza más usos que el límite total', async () => {
    await esperarErrorSql(
      insertar(admin, 'Cupones', { ...base(), LimiteTotal: 5, UsosActuales: 6 }),
      CHECK_O_FK,
    );
  });

  it('rechaza un código en minúsculas', async () => {
    await esperarErrorSql(insertar(admin, 'Cupones', { ...base(), Codigo: `cup${sufijo()}` }), CHECK_O_FK);
  });
});

describe('FR-027: carrito', () => {
  it('rechaza cantidad cero y variante repetida en el mismo carrito', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    const { idVariante } = await crearVariante(admin);
    const idCarrito = await insertar(admin, 'Carritos', { IDUsuario: idUsuario });
    await esperarErrorSql(
      insertar(admin, 'CarritoDetalle', { IDCarrito: idCarrito, IDVariante: idVariante, Cantidad: 0 }),
      CHECK_O_FK,
    );
    await insertar(admin, 'CarritoDetalle', { IDCarrito: idCarrito, IDVariante: idVariante, Cantidad: 1 });
    await esperarErrorSql(
      insertar(admin, 'CarritoDetalle', { IDCarrito: idCarrito, IDVariante: idVariante, Cantidad: 2 }),
      DUPLICADO,
    );
  });

  it('rechaza un segundo carrito activo del mismo cliente', async () => {
    const { idUsuario } = await crearUsuarioDirecto(admin);
    await insertar(admin, 'Carritos', { IDUsuario: idUsuario });
    await esperarErrorSql(insertar(admin, 'Carritos', { IDUsuario: idUsuario }), DUPLICADO);
  });

  it('rechaza un carrito sin usuario ni token de invitado', async () => {
    await esperarErrorSql(insertar(admin, 'Carritos', { Estado: 'Activo' }), CHECK_O_FK);
  });
});

describe('FR-027 y V: montos de checkout y pedido', () => {
  it('rechaza un total que no cuadra con subtotal, descuento y envío', async () => {
    const { idCheckout } = await crearPedido(admin);
    await esperarErrorSql(actualizar(admin, 'Checkouts', 'IDCheckout', idCheckout, { Total: 134.99 }), CHECK_O_FK);
  });

  it('rechaza un descuento mayor que el subtotal (total negativo)', async () => {
    const { idCheckout } = await crearPedido(admin);
    await esperarErrorSql(
      actualizar(admin, 'Checkouts', 'IDCheckout', idCheckout, { Descuento: 200, Total: -65 }),
      CHECK_O_FK,
    );
  });

  it('rechaza un segundo pedido del mismo checkout', async () => {
    const escenario = await crearPedido(admin);
    await esperarErrorSql(
      insertar(admin, 'Pedidos', {
        IDUsuario: escenario.idUsuario,
        IDCheckout: escenario.idCheckout,
        IDEstadoPedido: 1,
        IDDireccion: escenario.idDireccion,
        EntregaNombre: 'X',
        EntregaLinea1: 'X',
        EntregaMunicipio: 'X',
        EntregaDepartamento: 'X',
        EntregaTelefono: '5555',
        Subtotal: 100,
        Descuento: 0,
        CostoEnvio: 35,
        Total: 135,
        IVA: 14.46,
      }),
      DUPLICADO,
    );
  });

  it('rechaza un segundo pago del mismo pedido', async () => {
    const { idPedido } = await crearPedido(admin);
    const pago = () => ({
      IDPedido: idPedido,
      Monto: 135,
      Metodo: 'TARJETA_SIMULADA',
      Resultado: 'Aprobado',
      Referencia: `REF-${sufijo()}`,
    });
    await insertar(admin, 'Pagos', pago());
    await esperarErrorSql(insertar(admin, 'Pagos', pago()), DUPLICADO);
  });

  it('rechaza devolver más unidades de las vendidas en la línea', async () => {
    const { idPedidoDetalle } = await crearPedido(admin);
    await esperarErrorSql(
      actualizar(admin, 'PedidoDetalle', 'IDPedidoDetalle', idPedidoDetalle, { CantidadDevuelta: 2 }),
      CHECK_O_FK,
    );
  });

  it('el número de pedido se genera solo y es único', async () => {
    const { idPedido } = await crearPedido(admin);
    const { recordset } = await admin
      .request()
      .input('id', idPedido)
      .query<{ NumeroPedido: string }>('SELECT NumeroPedido FROM dbo.Pedidos WHERE IDPedido = @id');
    expect(recordset[0]?.NumeroPedido).toBe(`SC-${String(idPedido).padStart(8, '0')}`);
  });
});

describe('FR-029: transiciones de estado protegidas por la base de datos', () => {
  it('permite una transición definida (PendientePago → Pagado)', async () => {
    const { idPedido } = await crearPedido(admin);
    const pagado = await idCatalogo(admin, 'EstadosPedido', 'Pagado');
    await actualizar(admin, 'Pedidos', 'IDPedido', idPedido, { IDEstadoPedido: pagado });
  });

  it('rechaza una transición no definida (PendientePago → Entregado)', async () => {
    const { idPedido } = await crearPedido(admin);
    const entregado = await idCatalogo(admin, 'EstadosPedido', 'Entregado');
    await esperarErrorSql(
      actualizar(admin, 'Pedidos', 'IDPedido', idPedido, { IDEstadoPedido: entregado }),
      50301,
      'TRANSICION_INVALIDA',
    );
  });
});

describe('RF-03: kardex', () => {
  async function movimiento(codigo: string, cantidad: number, valores: Record<string, unknown> = {}) {
    const { idVariante } = await crearVariante(admin, { ExistenciaFisica: 0 });
    return insertar(admin, 'Kardex', {
      IDVariante: idVariante,
      IDTipoMovimiento: await idCatalogo(admin, 'TiposMovimiento', codigo),
      Cantidad: cantidad,
      ExistenciaAnterior: 10,
      ExistenciaResultante: 10 + cantidad,
      ...valores,
    });
  }

  it('acepta una entrada correcta', async () => {
    expect(await movimiento('ENTRADA', 5)).toBeGreaterThan(0);
  });

  it('rechaza una existencia resultante que no cuadra', async () => {
    await esperarErrorSql(movimiento('ENTRADA', 5, { ExistenciaResultante: 99 }), CHECK_O_FK);
  });

  it('rechaza un movimiento cuyo signo no coincide con su tipo', async () => {
    await esperarErrorSql(movimiento('AJUSTE_NEGATIVO', 3, { Motivo: 'Conteo físico' }), 50401, 'MOVIMIENTO_INVALIDO');
  });

  it('RF-03-AC2: rechaza un ajuste sin motivo', async () => {
    await esperarErrorSql(movimiento('AJUSTE_NEGATIVO', -3), 50401, 'MOVIMIENTO_INVALIDO');
    await esperarErrorSql(movimiento('AJUSTE_POSITIVO', 3, { Motivo: '   ' }), 50401, 'MOVIMIENTO_INVALIDO');
  });

  it('rechaza un movimiento que deja existencia negativa', async () => {
    await esperarErrorSql(
      movimiento('AJUSTE_NEGATIVO', -11, { Motivo: 'Merma', ExistenciaResultante: -1 }),
      CHECK_O_FK,
    );
  });
});

describe('hash de contraseña de prueba', () => {
  it('el formato de hash de prueba cabe en la columna', () => {
    expect(hashFalso().length).toBeLessThanOrEqual(255);
  });
});
