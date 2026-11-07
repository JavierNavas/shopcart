const miles = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const contarProductos = (cantidad: number) =>
  `${cantidad} ${cantidad === 1 ? "producto" : "productos"}`

export const contarArticulos = (cantidad: number) =>
  `${cantidad} ${cantidad === 1 ? "artículo" : "artículos"}`

export function formatearTiempo(segundos: number) {
  const minutos = Math.floor(segundos / 60)
  const resto = segundos % 60
  return `${String(minutos).padStart(2, "0")}:${String(resto).padStart(2, "0")}`
}

const fecha = new Intl.DateTimeFormat("es-GT", {
  timeZone: "America/Guatemala",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/**
 * Hora de la tienda, no la del equipo. Las fechas que salen de un JSON de la base vienen sin zona
 * y son UTC: sin marcarlas, el navegador las leería como hora local.
 */
function partesDeFecha(valor: string) {
  const conZona = /(?:Z|[+-]\d{2}:\d{2})$/.test(valor) ? valor : `${valor}Z`
  return Object.fromEntries(
    fecha
      .formatToParts(new Date(conZona))
      .map(({ type, value }) => [type, value])
  )
}

export function formatearDia(valor: string) {
  const { day, month, year } = partesDeFecha(valor)
  return `${day} ${month} ${year}`
}

export function formatearFecha(valor: string) {
  const { hour, minute } = partesDeFecha(valor)
  return `${formatearDia(valor)}, ${hour}:${minute}`
}

/** Formato fijo: el de `Intl` con moneda varía según el navegador. */
export const formatearPrecio = (monto: number) => `Q${miles.format(monto)}`
