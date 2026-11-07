/** Guatemala no cambia de horario: el día de la tienda siempre empieza a esta hora. */
const INICIO_DEL_DIA = "T00:00:00-06:00"

/** Su día siguiente tiene año de cinco cifras, y el API no lo acepta. */
const ULTIMO_DIA = "9999-12-31"

/** Día de calendario `AAAA-MM-DD` que llega en la URL; si no es válido, se ignora. */
export function leerFecha(valor: string | null) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined
  const dia = new Date(`${valor}T00:00:00Z`)
  if (Number.isNaN(dia.getTime()) || valor >= ULTIMO_DIA) return undefined
  return dia.toISOString().startsWith(valor) ? valor : undefined
}

export const inicioDelDia = (dia: string) => dia + INICIO_DEL_DIA

/** El API excluye `hasta`; quien filtra espera que el último día cuente. */
export function inicioDelDiaSiguiente(dia: string) {
  const siguiente = new Date(`${dia}T00:00:00Z`)
  siguiente.setUTCDate(siguiente.getUTCDate() + 1)
  return siguiente.toISOString().slice(0, 10) + INICIO_DEL_DIA
}
