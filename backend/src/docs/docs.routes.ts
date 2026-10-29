import { randomBytes } from 'node:crypto';
import { apiReference } from '@scalar/express-api-reference';
import { Router, type RequestHandler } from 'express';
import { operaciones as auth } from '../modules/auth/auth.docs.js';
import { operaciones as bitacora } from '../modules/bitacora/bitacora.docs.js';
import { operaciones as carrito } from '../modules/carrito/carrito.docs.js';
import { operaciones as checkout } from '../modules/checkout/checkout.docs.js';
import { operaciones as cupones } from '../modules/cupones/cupones.docs.js';
import { operaciones as direcciones } from '../modules/direcciones/direcciones.docs.js';
import { operaciones as catalogo } from '../modules/catalogo/catalogo.docs.js';
import { operaciones as inventario } from '../modules/inventario/inventario.docs.js';
import { operaciones as pedidos } from '../modules/pedidos/pedidos.docs.js';
import { operaciones as reportes } from '../modules/reportes/reportes.docs.js';
import { operaciones as usuarios } from '../modules/usuarios/usuarios.docs.js';
import { generarOpenApi, type Operacion } from './openapi.js';

// Versión fija del visor (la que corresponde a @scalar/express-api-reference 0.10.29), así el
// navegador nunca carga un script distinto al revisado.
const SCALAR_CDN = 'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.74.0';

const sistema: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/salud',
    etiqueta: 'Sistema',
    resumen: 'Estado del servidor',
    acceso: 'publico',
    respuestas: { 200: '`{ "estado": "ok" }`' },
  },
  {
    metodo: 'get',
    ruta: '/openapi.json',
    etiqueta: 'Sistema',
    resumen: 'Este documento OpenAPI',
    acceso: 'publico',
    respuestas: { 200: 'Documento OpenAPI 3.1' },
  },
  {
    metodo: 'get',
    ruta: '/docs',
    etiqueta: 'Sistema',
    resumen: 'Documentación interactiva (Scalar)',
    acceso: 'publico',
    respuestas: { 200: 'Página HTML' },
  },
];

const ETIQUETAS = [
  { name: 'Autenticación', description: 'Registro, inicio de sesión, renovación y cierre de sesión (RF-01).' },
  { name: 'Usuarios', description: 'Administración de usuarios y roles (RF-01).' },
  { name: 'Tienda', description: 'Catálogo público: categorías, búsqueda y detalle (RF-02).' },
  { name: 'Administración del catálogo', description: 'Categorías, productos, variantes y precios (RF-02).' },
  { name: 'Inventario', description: 'Entradas, ajustes, kardex y verificación de existencias (RF-03).' },
  { name: 'Carrito', description: 'Carrito de cliente o de invitado, con totales calculados en la base (RF-04).' },
  { name: 'Cupones', description: 'Gestión de cupones de porcentaje o monto fijo (RF-05).' },
  { name: 'Direcciones', description: 'Direcciones de entrega del cliente (RF-06).' },
  { name: 'Checkout', description: 'Reserva de 15 minutos y pago idempotente que crea el pedido (RF-06).' },
  { name: 'Pedidos', description: 'Seguimiento, cambios de estado con historial, cancelación y devoluciones (RF-07).' },
  {
    name: 'Reportes',
    description: 'Ventas, categorías, productos más vendidos y carritos abandonados para el dashboard (RF-08).',
  },
  { name: 'Bitácora', description: 'Auditoría inmutable de los cambios, consultable por el administrador (RF-09).' },
  { name: 'Sistema', description: 'Salud del servidor y documentación.' },
];

/** Todas las operaciones del API, en el orden en que aparecen en la documentación. */
export const operacionesDocumentadas: Operacion[] = [
  ...auth,
  ...usuarios,
  ...catalogo,
  ...inventario,
  ...carrito,
  ...cupones,
  ...direcciones,
  ...checkout,
  ...pedidos,
  ...reportes,
  ...bitacora,
  ...sistema,
];

let documento: ReturnType<typeof generarOpenApi> | undefined;
const openApi = () => (documento ??= generarOpenApi(operacionesDocumentadas, ETIQUETAS));

export function crearRutasDocs(): Router {
  const rutas = Router();

  rutas.get('/openapi.json', (_req, res) => {
    res.json(openApi());
  });

  rutas.get('/docs', (req, res, next) => {
    // Política propia solo para esta página: scripts únicamente con el nonce de esta respuesta.
    const nonce = randomBytes(16).toString('base64');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        `script-src 'nonce-${nonce}'`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
      ].join('; '),
    );
    // Los tipos de Scalar declaran su propio Request; en la práctica es un handler normal de Express.
    const pagina = apiReference({
      url: '/api/openapi.json',
      cdn: SCALAR_CDN,
      nonce,
      pageTitle: 'ShopCart API',
      telemetry: false,
      withDefaultFonts: false,
      hideClientButton: false,
      authentication: { preferredSecurityScheme: 'bearerAuth' },
      // El token pegado se guarda en el navegador y sobrevive a recargar la página.
      persistAuth: true,
    }) as unknown as RequestHandler;
    void pagina(req, res, next);
  });

  return rutas;
}
