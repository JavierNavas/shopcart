import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { operacionesDocumentadas } from '../../src/docs/docs.routes.js';

// Documentación del API: OpenAPI 3.1 generado desde los mismos esquemas zod que validan, y Scalar
// en /api/docs para leerla y probar los endpoints.

const app = crearApp();

interface Operacion {
  summary?: string;
  tags?: string[];
  security?: unknown[];
  parameters?: { name: string; in: string; required?: boolean; schema: Record<string, unknown> }[];
  requestBody?: {
    content: { 'application/json': { schema: { required?: string[]; properties: Record<string, unknown> } } };
  };
  responses: Record<string, unknown>;
}
interface Documento {
  openapi: string;
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, Operacion>>;
  components: { securitySchemes: Record<string, unknown> };
}

let doc: Documento;
beforeAll(async () => {
  const res = await request(app).get('/api/openapi.json');
  expect(res.status).toBe(200);
  doc = res.body as Documento;
});

const operaciones = () =>
  Object.entries(doc.paths).flatMap(([ruta, metodos]) =>
    Object.entries(metodos).map(([metodo, op]) => ({ ruta, metodo, op })),
  );
const op = (metodo: string, ruta: string) => doc.paths[ruta]?.[metodo] as Operacion;

/** Cuenta las rutas registradas en Express (recorre los routers anidados). */
function contarRutas(pila: { route?: { methods: Record<string, boolean> }; handle?: { stack?: unknown[] } }[]): number {
  return pila.reduce((total, capa) => {
    if (capa.route) return total + Object.keys(capa.route.methods).filter((m) => m !== '_all').length;
    if (capa.handle?.stack) return total + contarRutas(capa.handle.stack as typeof pila);
    return total;
  }, 0);
}

interface CapaExpress {
  route?: { path: string; methods: Record<string, boolean>; stack: { handle: unknown }[] };
  handle?: { stack?: CapaExpress[] };
}

/** Rutas registradas en Express con el último manejador de cada una (el controlador). */
function rutasExpress(pila: CapaExpress[]): { metodos: string[]; ruta: string; controlador: unknown }[] {
  return pila.flatMap((capa) => {
    if (capa.route) {
      const metodos = Object.keys(capa.route.methods).filter((m) => m !== '_all');
      return [{ metodos, ruta: capa.route.path, controlador: capa.route.stack.at(-1)?.handle }];
    }
    return capa.handle?.stack ? rutasExpress(capa.handle.stack) : [];
  });
}

describe('documento OpenAPI', () => {
  it('es OpenAPI 3.1 con título, versión y esquemas de seguridad', () => {
    expect(doc.openapi).toMatch(/^3\.1\./);
    expect(doc.info.title).toContain('ShopCart');
    expect(doc.components.securitySchemes).toHaveProperty('bearerAuth');
  });

  it('documenta todas las rutas que existen, y solo esas', async () => {
    const enExpress = contarRutas((app as unknown as { router: { stack: [] } }).router.stack);
    expect(operaciones().length).toBe(enExpress);

    // Cada ruta documentada responde algo distinto del 404 de "ruta inexistente".
    for (const { ruta, metodo } of operaciones()) {
      const url = `/api${ruta.replace(/\{[^}]+\}/g, '1')}`;
      const res = await request(app)[metodo as 'get'](url).send({});
      expect(res.body?.error?.message, `${metodo.toUpperCase()} ${ruta}`).not.toBe('El recurso no existe');
    }
  });

  it('cada operación documentada toma sus esquemas del mismo controlador que atiende esa ruta', () => {
    const rutas = rutasExpress((app as unknown as { router: { stack: CapaExpress[] } }).router.stack);
    for (const o of operacionesDocumentadas.filter((o) => o.etiqueta !== 'Sistema')) {
      const controlador = (o as { controlador?: unknown[] }).controlador;
      const atiende = rutas.some(
        (r) =>
          r.metodos.includes(o.metodo) &&
          o.ruta.endsWith(r.ruta === '/' ? '' : r.ruta) &&
          controlador?.includes(r.controlador) === true,
      );
      expect(atiende, `${o.metodo.toUpperCase()} ${o.ruta}`).toBe(true);
    }
  });

  it('cada operación tiene resumen, etiqueta y al menos una respuesta', () => {
    for (const { ruta, metodo, op: o } of operaciones()) {
      expect(o.summary, `${metodo} ${ruta}`).toBeTruthy();
      expect(o.tags?.length, `${metodo} ${ruta}`).toBe(1);
      expect(Object.keys(o.responses).length, `${metodo} ${ruta}`).toBeGreaterThan(0);
    }
  });

  it('el cuerpo sale del esquema zod (campos obligatorios y reglas)', () => {
    const registro = op('post', '/auth/registro').requestBody?.content['application/json'].schema;
    expect(registro?.required).toEqual(expect.arrayContaining(['correo', 'contrasena', 'nombres', 'apellidos']));
    expect(registro?.properties.contrasena).toMatchObject({ minLength: 8 });

    const producto = op('post', '/admin/catalogo/productos').requestBody?.content['application/json'].schema;
    expect(producto?.required).toEqual(expect.arrayContaining(['idCategoria', 'nombre', 'variantes']));
  });

  it('la query y la ruta se documentan como parámetros', () => {
    const busqueda = op('get', '/catalogo/productos').parameters ?? [];
    expect(busqueda.find((p) => p.name === 'sort')).toMatchObject({
      in: 'query',
      schema: { enum: ['nombre', 'precio', 'recientes'] },
    });
    expect(busqueda.find((p) => p.name === 'pageSize')?.schema).toMatchObject({ maximum: 100 });

    expect(op('get', '/catalogo/productos/{id}').parameters).toEqual([
      expect.objectContaining({ name: 'id', in: 'path', required: true }),
    ]);
  });

  it('las rutas protegidas piden token y documentan 401 y 403; las públicas no', () => {
    const inventario = op('post', '/inventario/variantes/{id}/ajustes');
    expect(inventario.security).toEqual([{ bearerAuth: [] }]);
    expect(inventario.responses).toHaveProperty('401');
    expect(inventario.responses).toHaveProperty('403');
    expect(inventario.responses).toHaveProperty('400');

    const tienda = op('get', '/catalogo/categorias');
    expect(tienda.security).toEqual([]);
    expect(tienda.responses).not.toHaveProperty('401');
  });
});

describe('guía para probar el API', () => {
  it('la portada explica el recorrido: login, token una sola vez, cabeceras especiales y compra por rol', () => {
    const guia = doc.info.description;
    for (const texto of [
      'admin@shopcart.gt',
      'operador@shopcart.gt',
      'cliente1@shopcart.gt',
      'cliente2@shopcart.gt',
      'accessToken',
      'una sola vez',
      '15 minutos',
      'Idempotency-Key',
      'X-Carrito-Token',
      'BIENVENIDA10',
      '0000',
    ]) {
      expect(guia, texto).toContain(texto);
    }
  });
});

describe('Scalar en /api/docs', () => {
  it('conserva el token pegado al recargar la página', async () => {
    const res = await request(app).get('/api/docs');
    expect(res.text).toMatch(/"persistAuth":\s*true/);
  });

  it('sirve la página que lee /api/openapi.json con una versión fija del CDN', async () => {
    const res = await request(app).get('/api/docs');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('/api/openapi.json');
    expect(res.text).toMatch(/cdn\.jsdelivr\.net\/npm\/@scalar\/api-reference@\d+\.\d+\.\d+/);
  });

  it('solo permite los scripts de la página con un nonce nuevo en cada petición', async () => {
    const [a, b] = [await request(app).get('/api/docs'), await request(app).get('/api/docs')];
    const nonce = /'nonce-([^']+)'/.exec(a.headers['content-security-policy'] ?? '')?.[1];
    expect(nonce).toBeTruthy();
    expect(a.text).toContain(`nonce="${nonce}"`);
    expect(a.headers['content-security-policy']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(b.headers['content-security-policy']).not.toContain(nonce);
  });

  it('el resto del API mantiene la política estricta de helmet', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
  });
});
