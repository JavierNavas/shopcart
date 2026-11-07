import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { firmarAccessToken } from '../../src/modules/auth/tokens.js';
import { comprar } from '../helpers/compra.js';
import { conexionAdmin, conexionApp } from '../helpers/db.js';
import { crearUsuarioDirecto, sufijo } from '../helpers/datos.js';
import { crearVariante } from '../helpers/escenario.js';

// S3: los listados del panel se ordenan en el servidor, por una lista blanca que traduce el SP.

const app = crearApp();
let comoAdmin: { Authorization: string };

type Fila = Record<string, unknown>;

const LISTADOS: {
  ruta: string;
  campos: string[];
  /** El orden sin parámetros: el mismo que tenía el listado antes de poder elegirlo. */
  inicial: { campo: string; order: 'asc' | 'desc' };
  extra?: Record<string, unknown>;
}[] = [
  {
    ruta: '/api/pedidos',
    campos: ['numeroPedido', 'total', 'creadoEn'],
    inicial: { campo: 'creadoEn', order: 'desc' },
  },
  {
    ruta: '/api/admin/cupones',
    campos: ['codigo', 'vigenteHasta', 'usosActuales', 'creadoEn'],
    inicial: { campo: 'creadoEn', order: 'desc' },
  },
  {
    ruta: '/api/inventario/existencias',
    campos: ['sku', 'producto', 'existenciaDisponible'],
    inicial: { campo: 'existenciaDisponible', order: 'asc' },
  },
  {
    ruta: '/api/admin/bitacora',
    campos: ['fecha', 'modulo', 'accion'],
    inicial: { campo: 'fecha', order: 'desc' },
  },
  {
    ruta: '/api/admin/reportes/carritos-abandonados',
    campos: ['ultimaActividadEn', 'subtotal', 'cantidadArticulos'],
    inicial: { campo: 'ultimaActividadEn', order: 'desc' },
    extra: { horas: 1 },
  },
];

/** La intercalación de la base no ordena el texto igual que JavaScript: guiones, acentos. */
const CAMPOS_DE_TEXTO = new Set(['numeroPedido', 'codigo', 'sku', 'producto', 'modulo', 'accion']);

function ordenado(valores: unknown[], order: 'asc' | 'desc') {
  return valores.every((valor, i) => {
    if (i === 0) return true;
    const anterior = valores[i - 1] as number | string;
    const actual = valor as number | string;
    return order === 'asc' ? anterior <= actual : anterior >= actual;
  });
}

async function pedir(ruta: string, query: Record<string, unknown>) {
  const res = await request(app)
    .get(ruta)
    .query({ pageSize: 100, ...query })
    .set(comoAdmin);
  expect(res.status).toBe(200);
  return res.body.items as Fila[];
}

async function dejarCarrito(
  idVariante: number,
  cantidad: number,
  horasAtras: number,
  admin: Awaited<ReturnType<typeof conexionAdmin>>,
) {
  const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'CLIENTE' });
  const cliente = { Authorization: `Bearer ${firmarAccessToken(idUsuario, 'CLIENTE').accessToken}` };
  await request(app).post('/api/carrito/items').set(cliente).send({ idVariante, cantidad });
  await admin
    .request()
    .input('IDUsuario', idUsuario)
    .input('Horas', horasAtras)
    .query(
      'UPDATE dbo.Carritos SET UltimaActividadEn = DATEADD(HOUR, -@Horas, SYSUTCDATETIME()) WHERE IDUsuario = @IDUsuario',
    );
}

beforeAll(async () => {
  const [conexion, admin] = await Promise.all([conexionApp(), conexionAdmin()]);
  const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'ADMIN' });
  comoAdmin = { Authorization: `Bearer ${firmarAccessToken(idUsuario, 'ADMIN').accessToken}` };

  await comprar(conexion, admin);
  await comprar(conexion, admin);
  for (const valor of [10, 20]) {
    await request(app)
      .post('/api/admin/cupones')
      .set(comoAdmin)
      .send({
        codigo: `ORD-${sufijo()}`,
        tipo: 'MONTO',
        valor,
        vigenteDesde: '2026-01-01T00:00:00-06:00',
        vigenteHasta: `20${50 + valor}-01-01T00:00:00-06:00`,
      });
  }
  const { idVariante } = await crearVariante(admin);
  await dejarCarrito(idVariante, 1, 5, admin);
  await dejarCarrito(idVariante, 3, 9, admin);
}, 60_000);

describe.each(LISTADOS)('orden de $ruta', ({ ruta, campos, inicial, extra }) => {
  it.each(campos)('ordena por %s en ambas direcciones', async (campo) => {
    const asc = await pedir(ruta, { ...extra, sort: campo, order: 'asc' });
    const desc = await pedir(ruta, { ...extra, sort: campo, order: 'desc' });

    expect(asc.length).toBeGreaterThanOrEqual(2);
    if (CAMPOS_DE_TEXTO.has(campo)) {
      expect(asc[0]?.[campo]).not.toEqual(desc[0]?.[campo]);
    } else {
      expect(
        ordenado(
          asc.map((f) => f[campo]),
          'asc',
        ),
      ).toBe(true);
      expect(
        ordenado(
          desc.map((f) => f[campo]),
          'desc',
        ),
      ).toBe(true);
    }
  });

  it('sin parámetros conserva su orden de siempre', async () => {
    const filas = await pedir(ruta, { ...extra });
    expect(
      ordenado(
        filas.map((f) => f[inicial.campo]),
        inicial.order,
      ),
    ).toBe(true);
  });

  it('rechaza un campo fuera de la lista blanca y una dirección inválida', async () => {
    const campo = await request(app).get(ruta).query({ sort: 'Clave; DROP TABLE' }).set(comoAdmin);
    expect([campo.status, campo.body.error?.code]).toEqual([400, 'VALIDACION']);
    const direccion = await request(app).get(ruta).query({ order: 'sideways' }).set(comoAdmin);
    expect([direccion.status, direccion.body.error?.code]).toEqual([400, 'VALIDACION']);
  });
});

describe('el SP valida el orden por su cuenta', () => {
  it.each([
    ['dbo.SP_Pedidos_Listar'],
    ['dbo.SP_Cupones_Listar'],
    ['dbo.SP_Inventario_ListarExistencias'],
    ['dbo.SP_Bitacora_Listar'],
    ['dbo.SP_Reportes_CarritosAbandonados'],
  ])('%s rechaza una columna desconocida', async (nombre) => {
    const admin = await conexionAdmin();
    const { idUsuario } = await crearUsuarioDirecto(admin, { rol: 'ADMIN' });
    await expect(
      admin.request().input('IDUsuarioAccion', idUsuario).input('OrdenarPor', 'HashContrasena').execute(nombre),
    ).rejects.toThrow(/Orden no permitido/);
  });
});
