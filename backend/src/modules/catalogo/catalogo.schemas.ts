import { z } from 'zod';
import { dinero, id, numeroOpcional, paginacion, versionEdicion } from '../../http/esquemas.js';

const texto = (max: number) => z.string().trim().min(1, 'Es obligatorio').max(max, `Máximo ${max} caracteres`);
const descripcion = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`).nullish();
const urlImagen = z.url({ protocol: /^https?$/ }).max(500);
/** Imágenes que sirve la web, sin subir de carpeta. */
const rutaLocal = z.string().regex(/^\/catalogo\/[a-z0-9-]+\.(svg|png|jpe?g|webp)$/);
const imagenes = z
  .array(z.union([urlImagen, rutaLocal], { error: 'Debe ser una URL http(s) o una ruta bajo /catalogo/' }))
  .max(10);

export const categoriaBody = z.object({ nombre: texto(100), descripcion: descripcion(500) });
export const categoriaActualizarBody = categoriaBody.extend({
  activa: z.boolean('Debe ser true o false'),
  versionEdicion,
});

export const varianteBody = z.object({
  sku: z
    .string()
    .trim()
    .min(1, 'Es obligatorio')
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/, 'El SKU solo admite letras sin acento, números, punto, guion y guion bajo'),
  precio: dinero,
  existenciaInicial: z.number().int('Debe ser un entero').min(0).max(1_000_000).optional(),
  atributos: z.record(texto(50), texto(50)).optional(),
});

export const productoBody = z.object({
  idCategoria: id,
  nombre: texto(150),
  descripcion: descripcion(2000),
  imagenes: imagenes.optional(),
  variantes: z.array(varianteBody).min(1, 'Necesita al menos una variante').max(100),
});

export const productoActualizarBody = z.object({
  idCategoria: id,
  nombre: texto(150),
  descripcion: descripcion(2000),
  activo: z.boolean('Debe ser true o false'),
  /** Si no se envía, las imágenes no cambian. */
  imagenes: imagenes.optional(),
  versionEdicion,
});

export const varianteActualizarBody = z.object({
  precio: dinero,
  activa: z.boolean('Debe ser true o false'),
  versionEdicion,
});

const ORDEN = { nombre: 'Nombre', precio: 'Precio', recientes: 'Recientes' } as const;

export const busquedaQuery = z
  .object({
    q: z.string().trim().max(100).optional(),
    categoria: z.preprocess((v) => (v === '' ? undefined : v), id.optional()),
    precioMin: numeroOpcional(z.number().min(0).max(1_000_000_000)),
    precioMax: numeroOpcional(z.number().min(0).max(1_000_000_000)),
    disponibles: z.stringbool().default(false),
    ...paginacion,
    sort: z
      .enum(['nombre', 'precio', 'recientes'])
      .default('nombre')
      .transform((campo) => ORDEN[campo]),
    order: z.enum(['asc', 'desc']).default('asc'),
  })
  .refine((q) => q.precioMin === undefined || q.precioMax === undefined || q.precioMin <= q.precioMax, {
    message: 'precioMin no puede ser mayor que precioMax',
    path: ['precioMin'],
  });

export type VarianteBody = z.infer<typeof varianteBody>;
export type ProductoBody = z.infer<typeof productoBody>;
export type ProductoActualizarBody = z.infer<typeof productoActualizarBody>;
export type VarianteActualizarBody = z.infer<typeof varianteActualizarBody>;
export type CategoriaBody = z.infer<typeof categoriaBody>;
export type CategoriaActualizarBody = z.infer<typeof categoriaActualizarBody>;
export type BusquedaQuery = z.infer<typeof busquedaQuery>;
