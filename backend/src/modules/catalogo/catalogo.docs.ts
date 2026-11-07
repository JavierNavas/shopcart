import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './catalogo.controller.js';

const tienda = 'Tienda';
const admin = 'Administración del catálogo';
const acceso: Operacion['acceso'] = ['ADMIN'];
const NO_EXISTE = 'No existe (`NO_ENCONTRADO`)';
const PAGINA = '`{ items, page, pageSize, total }`';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/catalogo/categorias',
    etiqueta: tienda,
    resumen: 'Categorías activas',
    descripcion: '`cantidadProductos` cuenta solo los productos visibles en la tienda.',
    acceso: 'publico',
    controlador: controlador.categorias,
    respuestas: { 200: '`{ items }`' },
  },
  {
    metodo: 'get',
    ruta: '/catalogo/productos',
    etiqueta: tienda,
    resumen: 'Buscar productos',
    descripcion:
      'Texto en nombre, descripción o SKU. El precio de un producto es el menor de sus variantes activas; `disponibles=true` deja solo los que tienen existencia.',
    acceso: 'publico',
    controlador: controlador.buscar,
    respuestas: { 200: PAGINA },
  },
  {
    metodo: 'get',
    ruta: '/catalogo/productos/:id',
    etiqueta: tienda,
    resumen: 'Detalle de un producto',
    descripcion:
      'Imágenes y variantes activas con su existencia disponible (no muestra existencia física ni reservada).',
    acceso: 'publico',
    controlador: controlador.detalle,
    respuestas: { 200: '`{ producto }`', 404: 'No existe o no está activo (`NO_ENCONTRADO`)' },
  },

  {
    metodo: 'get',
    ruta: '/admin/catalogo/categorias',
    etiqueta: admin,
    resumen: 'Todas las categorías',
    descripcion: 'Incluye las inactivas, con productos totales y visibles.',
    acceso,
    controlador: controlador.todasLasCategorias,
    respuestas: { 200: '`{ items }`' },
  },
  {
    metodo: 'post',
    ruta: '/admin/catalogo/categorias',
    etiqueta: admin,
    resumen: 'Crear categoría',
    acceso,
    controlador: controlador.crearCategoria,
    ejemplo: { nombre: 'Mascotas', descripcion: 'Alimento y accesorios' },
    respuestas: { 201: '`{ categoria }`', 409: 'Ya existe una con ese nombre (`CATEGORIA_DUPLICADA`)' },
  },
  {
    metodo: 'put',
    ruta: '/admin/catalogo/categorias/:id',
    etiqueta: admin,
    resumen: 'Modificar o desactivar categoría',
    descripcion: 'Una categoría inactiva oculta sus productos en la tienda.',
    acceso,
    controlador: controlador.actualizarCategoria,
    ejemplo: { nombre: 'Mascotas', descripcion: null, activa: false, versionEdicion: 1 },
    respuestas: {
      200: '`{ categoria }`',
      404: NO_EXISTE,
      409: '`EDICION_DESACTUALIZADA` (otra persona la cambió antes) o ya existe una con ese nombre (`CATEGORIA_DUPLICADA`)',
    },
  },
  {
    metodo: 'delete',
    ruta: '/admin/catalogo/categorias/:id',
    etiqueta: admin,
    resumen: 'Eliminar categoría',
    acceso,
    controlador: controlador.eliminarCategoria,
    respuestas: {
      204: 'Eliminada',
      404: NO_EXISTE,
      409: 'Tiene productos o cupones; desactívela (`CATEGORIA_CON_PRODUCTOS`, `CATEGORIA_CON_CUPONES`)',
    },
  },
  {
    metodo: 'get',
    ruta: '/admin/catalogo/productos',
    etiqueta: admin,
    resumen: 'Buscar productos (incluye inactivos)',
    acceso,
    controlador: controlador.buscarAdmin,
    respuestas: { 200: PAGINA },
  },
  {
    metodo: 'post',
    ruta: '/admin/catalogo/productos',
    etiqueta: admin,
    resumen: 'Crear producto con variantes',
    descripcion:
      'Todo en una transacción. El SKU se guarda en mayúsculas y solo admite `A-Z 0-9 . - _`. La existencia inicial entra al kardex como `ENTRADA`.',
    acceso,
    controlador: controlador.crearProducto,
    ejemplo: {
      idCategoria: 1,
      nombre: 'Camisa de lino',
      descripcion: 'Fresca para el calor',
      imagenes: ['https://picsum.photos/seed/lino/600/600'],
      variantes: [
        { sku: 'LIN-M-BLA', precio: 199.9, existenciaInicial: 10, atributos: { Talla: 'M', Color: 'Blanco' } },
        { sku: 'LIN-L-BLA', precio: 209.9, existenciaInicial: 5, atributos: { Talla: 'L', Color: 'Blanco' } },
      ],
    },
    respuestas: {
      201: '`{ producto }`',
      404: 'La categoría no existe (`NO_ENCONTRADO`)',
      409: 'SKU o combinación de atributos repetida (`SKU_DUPLICADO`, `COMBINACION_DUPLICADA`)',
    },
  },
  {
    metodo: 'get',
    ruta: '/admin/catalogo/productos/:id',
    etiqueta: admin,
    resumen: 'Detalle completo de un producto',
    descripcion: 'Incluye variantes inactivas y existencia física y reservada.',
    acceso,
    controlador: controlador.detalleAdmin,
    respuestas: { 200: '`{ producto }`', 404: NO_EXISTE },
  },
  {
    metodo: 'put',
    ruta: '/admin/catalogo/productos/:id',
    etiqueta: admin,
    resumen: 'Modificar producto',
    descripcion: 'Si no se envía `imagenes`, las imágenes no cambian.',
    acceso,
    controlador: controlador.actualizarProducto,
    ejemplo: {
      idCategoria: 1,
      nombre: 'Camisa de lino',
      descripcion: 'Fresca para el calor',
      activo: true,
      versionEdicion: 1,
    },
    respuestas: {
      200: '`{ producto }`',
      404: NO_EXISTE,
      409: 'Otra persona lo cambió antes (`EDICION_DESACTUALIZADA`): vuelva a leerlo',
    },
  },
  {
    metodo: 'delete',
    ruta: '/admin/catalogo/productos/:id',
    etiqueta: admin,
    resumen: 'Eliminar o desactivar producto',
    descripcion: 'Con historial (kardex, pedidos, carritos) se desactiva; sin historial se borra.',
    acceso,
    controlador: controlador.eliminarProducto,
    respuestas: { 200: '`{ accion: "ELIMINADO" | "DESACTIVADO" }`', 404: NO_EXISTE },
  },
  {
    metodo: 'post',
    ruta: '/admin/catalogo/productos/:id/variantes',
    etiqueta: admin,
    resumen: 'Agregar variante',
    acceso,
    controlador: controlador.agregarVariante,
    ejemplo: { sku: 'LIN-XL-BLA', precio: 219.9, existenciaInicial: 3, atributos: { Talla: 'XL', Color: 'Blanco' } },
    respuestas: {
      201: '`{ producto }`',
      404: NO_EXISTE,
      409: 'SKU o combinación de atributos repetida (`SKU_DUPLICADO`, `COMBINACION_DUPLICADA`)',
    },
  },
  {
    metodo: 'put',
    ruta: '/admin/catalogo/variantes/:id',
    etiqueta: admin,
    resumen: 'Cambiar precio o estado de una variante',
    descripcion:
      'El cambio de precio queda en bitácora con el valor anterior y el nuevo. El SKU y los atributos no cambian.',
    acceso,
    controlador: controlador.actualizarVariante,
    ejemplo: { precio: 189.9, activa: true, versionEdicion: 1 },
    respuestas: {
      200: '`{ producto }`',
      409: 'Otra persona lo cambió antes (`EDICION_DESACTUALIZADA`): vuelva a leerlo',
      404: 'La variante no existe (`NO_ENCONTRADO`)',
    },
  },
];
