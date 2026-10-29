import { z } from 'zod';
import type { Controlador } from '../http/manejador.js';
import type { CodigoRol } from '../types/express.js';

// El documento OpenAPI se arma con los mismos esquemas zod que validan cada ruta, así la
// documentación no puede quedar desfasada de lo que el API realmente acepta.

export type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface Operacion {
  metodo: Metodo;
  /** Ruta bajo /api con la sintaxis de Express (`/productos/:id`). */
  ruta: string;
  etiqueta: string;
  resumen: string;
  descripcion?: string;
  /**
   * Quién puede llamarla: cualquiera, cualquiera con sesión opcional (invitado o usuario), cualquier
   * usuario con sesión o solo ciertos roles.
   */
  acceso: 'publico' | 'opcional' | 'sesion' | CodigoRol[];
  /** Controlador que atiende la ruta: de él salen los esquemas de body, query, ruta y cabeceras. */
  controlador?: Controlador;
  /** Respuesta correcta y errores propios de la operación; 400, 401 y 403 se agregan solos. */
  respuestas: Record<number, string>;
  /** Ejemplo del cuerpo para "probar" desde Scalar. */
  ejemplo?: unknown;
}

export interface Etiqueta {
  name: string;
  description: string;
}

type EsquemaJson = { properties?: Record<string, unknown>; required?: string[] } & Record<string, unknown>;

const aJsonSchema = (esquema: z.ZodType): EsquemaJson => {
  // io 'input': se documenta lo que el cliente envía (antes de transformaciones y valores por defecto).
  const json = z.toJSONSchema(esquema, { io: 'input', unrepresentable: 'any' }) as EsquemaJson;
  delete json.$schema;
  return json;
};

function parametros(esquema: z.ZodType | undefined, ubicacion: 'query' | 'path' | 'header') {
  if (!esquema) return [];
  const { properties = {}, required = [] } = aJsonSchema(esquema);
  return Object.entries(properties).map(([name, schema]) => ({
    // Node entrega las cabeceras en minúsculas; se documentan con su forma habitual.
    name:
      ubicacion === 'header'
        ? name.replace(/(^|-)(\w)/g, (_, guion: string, letra: string) => guion + letra.toUpperCase())
        : name,
    in: ubicacion,
    required: ubicacion === 'path' || required.includes(name),
    schema,
  }));
}

const ERROR = { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } };

function respuestas(o: Operacion) {
  const todas: Record<string, { description: string; content?: unknown }> = {};
  for (const [estado, descripcion] of Object.entries(o.respuestas)) {
    todas[estado] = Number(estado) >= 400 ? { description: descripcion, content: ERROR } : { description: descripcion };
  }
  const agregar = (estado: number, descripcion: string) => {
    todas[estado] ??= { description: descripcion, content: ERROR };
  };
  const e = o.controlador?.esquemas ?? {};
  if (e.body || e.query || e.params || e.headers)
    agregar(400, 'Datos no válidos (`VALIDACION`, con el detalle por campo)');
  if (o.acceso === 'opcional')
    agregar(401, 'Se envió un token de sesión inválido o vencido (`TOKEN_INVALIDO`, `TOKEN_EXPIRADO`)');
  else if (o.acceso !== 'publico') agregar(401, 'Falta el token o expiró (`TOKEN_INVALIDO`)');
  if (Array.isArray(o.acceso)) agregar(403, `Solo ${o.acceso.join(' o ')} (\`PERMISO_DENEGADO\`)`);
  return todas;
}

function operacion(o: Operacion) {
  const acceso =
    o.acceso === 'publico'
      ? 'Público.'
      : o.acceso === 'opcional'
        ? 'Invitado (sin sesión) o con sesión.'
        : o.acceso === 'sesion'
          ? 'Requiere sesión.'
          : `Rol: ${o.acceso.join(', ')}.`;
  const seguridad = { publico: [], opcional: [{}, { bearerAuth: [] }], sesion: [{ bearerAuth: [] }] };
  const e = o.controlador?.esquemas ?? {};
  return {
    operationId: `${o.metodo}${o.ruta.replace(/[/:](\w)/g, (_, letra: string) => letra.toUpperCase())}`,
    summary: o.resumen,
    description: [acceso, o.descripcion].filter(Boolean).join('\n\n'),
    tags: [o.etiqueta],
    security: Array.isArray(o.acceso) ? [{ bearerAuth: [] }] : seguridad[o.acceso],
    parameters: [...parametros(e.params, 'path'), ...parametros(e.query, 'query'), ...parametros(e.headers, 'header')],
    ...(e.body && {
      requestBody: {
        required: true,
        content: {
          'application/json': { schema: aJsonSchema(e.body), ...(o.ejemplo !== undefined && { example: o.ejemplo }) },
        },
      },
    }),
    responses: respuestas(o),
  };
}

export function generarOpenApi(operaciones: Operacion[], etiquetas: Etiqueta[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const o of operaciones) {
    const ruta = o.ruta.replace(/:(\w+)/g, '{$1}');
    (paths[ruta] ??= {})[o.metodo] = operacion(o);
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'ShopCart API',
      version: '1.0.0',
      description: [
        'API de la tienda ShopCart. Todo el acceso a datos pasa por procedimientos almacenados de SQL Server.',
        '',
        '## Cómo probar',
        '',
        '1. Abra **Autenticación → Iniciar sesión**, pulse **Test Request** y luego **Send**.',
        '2. Copie el valor de `accessToken` de la respuesta (sin comillas).',
        '3. Péguelo **una sola vez** en **Authentication → Bearer Token**: queda aplicado a todos los endpoints',
        '   y se conserva aunque recargue la página.',
        '4. El token dura **15 minutos**. Si una petición responde `401`, vuelva a iniciar sesión y pegue el nuevo.',
        '   Para cambiar de rol, inicie sesión con otro usuario y reemplace el token.',
        '',
        '| Rol | Correo | Contraseña |',
        '|-----|--------|------------|',
        '| Administrador | `admin@shopcart.gt` | `Admin1234` |',
        '| Operador | `operador@shopcart.gt` | `Operador1234` |',
        '| Cliente | `cliente1@shopcart.gt` | `Cliente1234` |',
        '| Otro cliente | `cliente2@shopcart.gt` | `Cliente1234` |',
        '',
        '**Cabeceras especiales** (además del token):',
        '',
        '- `Idempotency-Key`: obligatoria al pagar; cualquier UUID, por ejemplo `3f1c2a9e-5b7d-4c8e-9a01-2b3c4d5e6f70`.',
        '  Repetir el pago con la misma clave devuelve el mismo pedido (`Idempotent-Replayed: true`).',
        '- `X-Carrito-Token`: solo para el carrito **sin sesión**; es el `tokenInvitado` que devuelve el primer',
        '  `POST /carrito/items`.',
        '',
        '**Recorrido de compra** (con el token de `cliente1@shopcart.gt`):',
        '',
        '1. `GET /catalogo/productos?disponibles=true` → elija un producto; `GET /catalogo/productos/{id}` → tome un',
        '   `idVariante` con `disponible: true`.',
        '2. `POST /carrito/items` con `{ "idVariante": …, "cantidad": 1 }`.',
        '3. `POST /carrito/cupon` con `{ "codigo": "BIENVENIDA10" }` (opcional).',
        '4. `POST /direcciones` → guarde el `idDireccion`.',
        '5. `POST /checkout` con `{ "idDireccion": … }`: reserva la existencia 15 minutos; guarde el `idCheckout`',
        '   y el `resumen.total`.',
        '6. `POST /checkout/{id}/pagar` con la `Idempotency-Key` y',
        '   `{ "totalEsperado": <total>, "tarjeta": { "ultimosDigitos": "4242" } }`. Con `"0000"` el pago se rechaza.',
        '7. Con el token de `operador@shopcart.gt`: `POST /pedidos/{id}/estado` con `{ "estado": "EnPreparacion" }`.',
        '8. Con el token de `cliente2@shopcart.gt`: `GET /pedidos/{id}` del pedido anterior responde `404`.',
        '',
        '## Errores',
        '',
        'Todo error responde `{ "error": { "code", "message", "details", "requestId" } }`. El `requestId` también',
        'viaja en la cabecera `X-Request-Id` y sirve para buscar la petición en el registro del servidor.',
      ].join('\n'),
    },
    servers: [{ url: '/api', description: 'Este servidor' }],
    tags: etiquetas,
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Access token de `POST /auth/login` (dura 15 min).',
        },
        cookieRefresh: {
          type: 'apiKey',
          in: 'cookie',
          name: 'rt',
          description: 'Cookie httpOnly que deja el login; la usa `POST /auth/refresh`.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message', 'details', 'requestId'],
              properties: {
                code: { type: 'string', examples: ['VALIDACION'] },
                message: { type: 'string' },
                details: {
                  type: 'array',
                  items: { type: 'object', properties: { campo: { type: 'string' }, mensaje: { type: 'string' } } },
                },
                requestId: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
}
