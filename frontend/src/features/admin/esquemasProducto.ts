import { z } from "zod"

const tope = (maximo: number) => `Máximo ${maximo} caracteres`

const MENSAJE_IMAGEN = "Debe ser una URL http(s) o una ruta bajo /catalogo/"
const MENSAJE_PRECIO = "Escribe un monto con máximo 2 decimales"
const PRECIO_MAXIMO = 1_000_000_000
const EXISTENCIA_MAXIMA = 1_000_000
export const MAX_VARIANTES = 100
/** Tope de la pantalla: el API no fija uno. */
export const MAX_ATRIBUTOS = 20

const esRutaLocal = (url: string) =>
  /^\/catalogo\/[a-z0-9-]+\.(svg|png|jpe?g|webp)$/.test(url)

function esUrlWeb(url: string) {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol)
  } catch {
    return false
  }
}

// Mismas reglas del API: aquí solo adelantan el aviso; quien decide es el servidor.
const imagenes = z
  .array(
    z.object({
      url: z
        .string()
        .trim()
        .max(500, tope(500))
        .refine((url) => esRutaLocal(url) || esUrlWeb(url), MENSAJE_IMAGEN),
    })
  )
  .max(10, "Máximo 10 imágenes")
  .transform((lista) => lista.map(({ url }) => url))

const precio = z
  .string()
  .trim()
  .min(1, "Escribe el precio")
  .regex(/^\d+(\.\d{1,2})?$/, MENSAJE_PRECIO)
  .transform(Number)
  .refine((monto) => monto > 0, "Debe ser mayor que cero")
  .refine((monto) => monto <= PRECIO_MAXIMO, "Monto demasiado grande")

const existencia = z
  .string()
  .trim()
  .regex(/^\d*$/, "Escribe un número entero")
  .transform((valor) => (valor === "" ? undefined : Number(valor)))
  .refine(
    (valor) => valor === undefined || valor <= EXISTENCIA_MAXIMA,
    "Máximo 1,000,000"
  )

const atributo = z.object({
  nombre: z.string().trim().min(1, "Escribe el atributo").max(50, tope(50)),
  valor: z.string().trim().min(1, "Escribe el valor").max(50, tope(50)),
})

const variante = z.object({
  sku: z
    .string()
    .trim()
    .min(1, "Escribe el SKU")
    .max(50, tope(50))
    .regex(
      /^[A-Za-z0-9._-]+$/,
      "El SKU solo admite letras sin acento, números, punto, guion y guion bajo"
    ),
  precio,
  existenciaInicial: existencia,
  atributos: z.array(atributo).max(MAX_ATRIBUTOS),
})

const datosBase = {
  idCategoria: z.string().min(1, "Elige una categoría").transform(Number),
  nombre: z.string().trim().min(1, "Escribe el nombre").max(150, tope(150)),
  descripcion: z
    .string()
    .trim()
    .max(2000, tope(2000))
    .transform((valor) => valor || null),
  imagenes,
}

const clave = (texto: string) => texto.trim().toLowerCase()

/** Marca cada repetido en la fila que repite, no en la primera. */
function marcarRepetidos(
  textos: string[],
  mensaje: string,
  ruta: (indice: number) => (string | number)[],
  contexto: z.RefinementCtx
) {
  const vistos = new Set<string>()
  textos.forEach((texto, indice) => {
    if (texto && vistos.has(clave(texto))) {
      contexto.addIssue({
        code: "custom",
        message: mensaje,
        path: ruta(indice),
      })
    }
    vistos.add(clave(texto))
  })
}

function marcarAtributosRepetidos(
  variantes: { atributos: { nombre: string }[] }[],
  contexto: z.RefinementCtx
) {
  variantes.forEach((v, i) =>
    marcarRepetidos(
      v.atributos.map((a) => a.nombre),
      "Este atributo está repetido",
      (j) => ["variantes", i, "atributos", j, "nombre"],
      contexto
    )
  )
}

const aCuerpoVariante = ({
  atributos,
  existenciaInicial,
  ...resto
}: z.output<typeof variante>) => ({
  ...resto,
  ...(existenciaInicial !== undefined && { existenciaInicial }),
  ...(atributos.length > 0 && {
    atributos: Object.fromEntries(
      atributos.map(({ nombre, valor }) => [nombre, valor])
    ),
  }),
})

export const esquemaProductoNuevo = z
  .object({
    ...datosBase,
    variantes: z.array(variante).min(1).max(MAX_VARIANTES),
  })
  .superRefine(({ variantes }, contexto) => {
    marcarRepetidos(
      variantes.map((v) => v.sku),
      "Este SKU está repetido",
      (i) => ["variantes", i, "sku"],
      contexto
    )
    marcarAtributosRepetidos(variantes, contexto)
  })
  .transform(({ variantes, ...producto }) => ({
    ...producto,
    variantes: variantes.map(aCuerpoVariante),
  }))

/** Misma forma que `variantes` del producto nuevo, para reutilizar sus campos. */
export const esquemaVarianteNueva = z
  .object({ variantes: z.tuple([variante]) })
  .superRefine(({ variantes }, contexto) =>
    marcarAtributosRepetidos(variantes, contexto)
  )
  .transform(({ variantes: [nueva] }) => aCuerpoVariante(nueva))

export const esquemaPrecioVariante = z.object({ precio })

export const esquemaProductoEdicion = z.object({
  ...datosBase,
  activo: z.boolean(),
})

const CAMPOS_SIMPLES =
  /^(idCategoria|nombre|descripcion|variantes\.\d+\.(sku|precio|existenciaInicial))$/

function aCampoVisible(ruta: string) {
  const imagen = /^imagenes\.(\d+)$/.exec(ruta)
  if (imagen) return `imagenes.${imagen[1]}.url`
  return CAMPOS_SIMPLES.test(ruta) ? ruta : undefined
}

/** `completo` en falso pide el aviso general: un detalle sin campo en pantalla se perdería. */
export function repartirErrores(detalles: Record<string, string>) {
  const lista = Object.entries(detalles)
  const campos = lista.flatMap(([ruta, mensaje]) => {
    const campo = aCampoVisible(ruta)
    return campo ? [[campo, mensaje] as const] : []
  })
  return {
    campos,
    completo: lista.length > 0 && campos.length === lista.length,
  }
}

export type FormularioProductoNuevo = z.input<typeof esquemaProductoNuevo>
export type FormularioProductoEdicion = z.input<typeof esquemaProductoEdicion>
export type DatosProductoNuevo = z.output<typeof esquemaProductoNuevo>
export type DatosProductoEdicion = z.output<typeof esquemaProductoEdicion>
export type FormularioVarianteNueva = z.input<typeof esquemaVarianteNueva>
export type FormularioPrecioVariante = z.input<typeof esquemaPrecioVariante>
