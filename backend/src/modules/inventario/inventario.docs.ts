import type { Operacion } from '../../docs/openapi.js';
import { idParams } from '../../http/esquemas.js';
import { ajusteBody, entradaBody, existenciasQuery, kardexQuery } from './inventario.schemas.js';

const etiqueta = 'Inventario';
const acceso: Operacion['acceso'] = ['OPERADOR', 'ADMIN'];
const VARIANTE = 'La variante no existe (`NO_ENCONTRADO`)';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/inventario/existencias',
    etiqueta,
    resumen: 'Existencias por variante',
    descripcion: 'Física, reservada y disponible. `soloAgotados=true` deja las que no tienen disponible.',
    acceso,
    query: existenciasQuery,
    respuestas: { 200: '`{ items, page, pageSize, total }`' },
  },
  {
    metodo: 'get',
    ruta: '/inventario/verificacion',
    etiqueta,
    resumen: 'Verificar que el kardex cuadra',
    descripcion: 'Compara la existencia de cada variante con la suma de sus movimientos.',
    acceso,
    respuestas: { 200: '`{ cuadra, diferencias }`' },
  },
  {
    metodo: 'post',
    ruta: '/inventario/variantes/:id/entradas',
    etiqueta,
    resumen: 'Registrar entrada de mercadería',
    acceso,
    params: idParams,
    body: entradaBody,
    ejemplo: { cantidad: 20, motivo: 'Factura 1234' },
    respuestas: { 201: '`{ existencia }`', 404: VARIANTE },
  },
  {
    metodo: 'post',
    ruta: '/inventario/variantes/:id/ajustes',
    etiqueta,
    resumen: 'Ajustar existencia',
    descripcion:
      'Cantidad con signo (+ suma, − resta) y motivo obligatorio. No puede dejar la existencia negativa ni menor a lo reservado.',
    acceso,
    params: idParams,
    body: ajusteBody,
    ejemplo: { cantidad: -2, motivo: 'Producto dañado' },
    respuestas: {
      201: '`{ existencia }`',
      404: VARIANTE,
      422: 'La existencia quedaría negativa o menor a lo reservado (`EXISTENCIA_INSUFICIENTE`)',
    },
  },
  {
    metodo: 'get',
    ruta: '/inventario/variantes/:id/kardex',
    etiqueta,
    resumen: 'Kardex de una variante',
    descripcion: 'Movimientos del más reciente al más antiguo, con existencia anterior y resultante, motivo y usuario.',
    acceso,
    params: idParams,
    query: kardexQuery,
    respuestas: { 200: '`{ items, page, pageSize, total }`', 404: VARIANTE },
  },
];
