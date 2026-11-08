import { z } from "zod"

import { TIPOS_CUPON, type Cupon, type DatosCupon } from "@/api/cupones"
import { ANIO_MINIMO, aHoraTienda, ZONA_TIENDA } from "@/lib/fechasFiltro"

const MENSAJE_MONTO = "Escribe un monto"
const MENSAJE_FECHA = "Escribe una fecha válida"
const MONTO = /^\d+(\.\d{1,2})?$/
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/
/** Con la zona horaria, el último día de 9999 cae en el año 10000 y la base lo rechaza. */
const ANIO_TOPE = "9999"
const MONTO_MAXIMO = 1_000_000_000
const LIMITE_MAXIMO = 1_000_000

const monto = z.string().trim().regex(MONTO, MENSAJE_MONTO)

const montoOpcional = z
  .string()
  .trim()
  .refine((v) => v === "" || MONTO.test(v), MENSAJE_MONTO)
  .transform(Number)
  .refine((v) => v <= MONTO_MAXIMO, "Monto demasiado grande")

const limite = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= LIMITE_MAXIMO),
    `Escribe un entero de 1 a ${LIMITE_MAXIMO.toLocaleString("en-US")}`
  )
  .transform((v) => (v === "" ? null : Number(v)))

// `datetime-local` entrega años a medio escribir, como 0002, que el API aceptaría.
const fecha = z
  .string()
  .refine(
    (v) => FECHA.test(v) && v >= ANIO_MINIMO && v < ANIO_TOPE,
    MENSAJE_FECHA
  )
  .transform((v) =>
    v.length === 16 ? `${v}:00${ZONA_TIENDA}` : v + ZONA_TIENDA
  )

// Mismas reglas del API: aquí solo adelantan el aviso; quien decide es el servidor.
export const esquemaCupon = z
  .object({
    codigo: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9_-]{3,30}$/,
        "De 3 a 30 letras sin acento, números, guion o guion bajo"
      )
      .transform((c) => c.toUpperCase()),
    descripcion: z
      .string()
      .trim()
      .max(250, "Máximo 250 caracteres")
      .transform((d) => d || null),
    tipo: z.enum(TIPOS_CUPON),
    valor: monto
      .transform(Number)
      .refine((v) => v > 0, "Debe ser mayor que cero")
      .refine((v) => v <= MONTO_MAXIMO, "Monto demasiado grande"),
    vigenteDesde: fecha,
    vigenteHasta: fecha,
    montoMinimo: montoOpcional,
    limiteTotal: limite,
    limitePorCliente: limite,
    idCategoria: z.string().transform((id) => (id ? Number(id) : null)),
    activo: z.boolean(),
  })
  .refine((c) => c.tipo !== "PORCENTAJE" || c.valor <= 100, {
    message: "Un porcentaje no puede pasar de 100",
    path: ["valor"],
  })
  .refine((c) => c.vigenteHasta > c.vigenteDesde, {
    message: "Debe ser posterior al inicio",
    path: ["vigenteHasta"],
  })

export type FormularioCupon = z.input<typeof esquemaCupon>

export const FORMULARIO_CUPON_VACIO: FormularioCupon = {
  codigo: "",
  descripcion: "",
  tipo: "PORCENTAJE",
  valor: "",
  vigenteDesde: "",
  vigenteHasta: "",
  montoMinimo: "",
  limiteTotal: "",
  limitePorCliente: "",
  idCategoria: "",
  activo: true,
}

export const cuponAFormulario = (cupon: Cupon): FormularioCupon => ({
  codigo: cupon.codigo,
  descripcion: cupon.descripcion ?? "",
  tipo: cupon.tipo,
  valor: cupon.valor.toFixed(2),
  vigenteDesde: aHoraTienda(cupon.vigenteDesde),
  vigenteHasta: aHoraTienda(cupon.vigenteHasta),
  montoMinimo: cupon.montoMinimo.toFixed(2),
  limiteTotal: cupon.limiteTotal?.toString() ?? "",
  limitePorCliente: cupon.limitePorCliente?.toString() ?? "",
  idCategoria: cupon.idCategoria?.toString() ?? "",
  activo: cupon.activo,
})

const mismaFecha = (formulario: string, original: string) =>
  formulario === aHoraTienda(original) + ZONA_TIENDA

/**
 * El campo llega hasta segundos. Sin esto, guardar recorta los milisegundos de una fecha que nadie
 * tocó y la bitácora registra una modificación que no ocurrió.
 */
export const conservarVigencia = (
  datos: DatosCupon,
  cupon: Cupon
): DatosCupon => ({
  ...datos,
  vigenteDesde: mismaFecha(datos.vigenteDesde, cupon.vigenteDesde)
    ? cupon.vigenteDesde
    : datos.vigenteDesde,
  vigenteHasta: mismaFecha(datos.vigenteHasta, cupon.vigenteHasta)
    ? cupon.vigenteHasta
    : datos.vigenteHasta,
})
