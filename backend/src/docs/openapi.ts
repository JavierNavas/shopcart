import { z } from 'zod';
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
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
  headers?: z.ZodType;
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
    name: ubicacion === 'header' ? name.replace(/(^|-)(\w)/g, (_, guion: string, letra: string) => guion + letra.toUpperCase()) : name,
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
  if (o.body || o.query || o.params || o.headers) agregar(400, 'Datos no válidos (`VALIDACION`, con el detalle por campo)');
  if (o.acceso === 'opcional') agregar(401, 'Se envió un token de sesión inválido o vencido (`TOKEN_INVALIDO`, `TOKEN_EXPIRADO`)');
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
  return {
    operationId: `${o.metodo}${o.ruta.replace(/[/:](\w)/g, (_, letra: string) => letra.toUpperCase())}`,
    summary: o.resumen,
    description: [acceso, o.descripcion].filter(Boolean).join('\n\n'),
    tags: [o.etiqueta],
    security: Array.isArray(o.acceso) ? [{ bearerAuth: [] }] : seguridad[o.acceso],
    parameters: [...parametros(o.params, 'path'), ...parametros(o.query, 'query'), ...parametros(o.headers, 'header')],
    ...(o.body && {
      requestBody: {
        required: true,
        content: { 'application/json': { schema: aJsonSchema(o.body), ...(o.ejemplo !== undefined && { example: o.ejemplo }) } },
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
        '**Cómo probar:** inicia sesión en `POST /auth/login` (usuarios de prueba en el README, por ejemplo',
        '`admin@shopcart.gt`), copia el `accessToken` y pégalo en *Authentication → bearerAuth*.',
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
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Access token de `POST /auth/login` (dura 15 min).' },
        cookieRefresh: { type: 'apiKey', in: 'cookie', name: 'rt', description: 'Cookie httpOnly que deja el login; la usa `POST /auth/refresh`.' },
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
