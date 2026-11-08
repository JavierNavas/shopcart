/** Guatemala no cambia de horario: la tienda siempre está en esta zona. */
export const ZONA_TIENDA = "-06:00"
const DESFASE_TIENDA_MS = 6 * 60 * 60 * 1000
const INICIO_DEL_DIA = `T00:00:00${ZONA_TIENDA}`

/** Un año menor es uno a medio escribir: el campo emite 0002 mientras se teclea 2026. */
export const ANIO_MINIMO = "2000"

/** Su día siguiente tiene año de cinco cifras, y el API no lo acepta. */
const ULTIMO_DIA = "9999-12-31"

/** Día de calendario `AAAA-MM-DD` que llega en la URL; si no es válido, se ignora. */
export function leerFecha(valor: string | null) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined
  const dia = new Date(`${valor}T00:00:00Z`)
  if (Number.isNaN(dia.getTime()) || valor >= ULTIMO_DIA) return undefined
  return dia.toISOString().startsWith(valor) ? valor : undefined
}

/** Instante del API como `AAAA-MM-DDTHH:mm:ss` en hora de la tienda, para `datetime-local`. */
export const aHoraTienda = (instante: string) =>
  new Date(Date.parse(instante) - DESFASE_TIENDA_MS).toISOString().slice(0, 19)

export const fechaDeHoy = () =>
  aHoraTienda(new Date().toISOString()).slice(0, 10)

export function restarDias(dia: string, dias: number) {
  const fecha = new Date(`${dia}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() - dias)
  return fecha.toISOString().slice(0, 10)
}

export const inicioDelDia = (dia: string) => dia + INICIO_DEL_DIA

/** El API excluye `hasta`; quien filtra espera que el último día cuente. */
export function inicioDelDiaSiguiente(dia: string) {
  const siguiente = new Date(`${dia}T00:00:00Z`)
  siguiente.setUTCDate(siguiente.getUTCDate() + 1)
  return siguiente.toISOString().slice(0, 10) + INICIO_DEL_DIA
}
