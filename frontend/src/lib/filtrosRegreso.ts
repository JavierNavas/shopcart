/** Filtros que la lista dejó en `location.state` al abrir un detalle; un enlace directo no los trae. */
export function filtrosDeRegreso(estado: unknown) {
  const filtros = (estado as { filtros?: unknown } | null)?.filtros
  return typeof filtros === "string" ? filtros : ""
}
