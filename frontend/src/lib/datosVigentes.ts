interface Consulta<T> {
  data?: T
  isPlaceholderData: boolean
  isError: boolean
}

/**
 * Los datos anteriores sirven de relleno mientras carga la consulta nueva, salvo que estén vacíos,
 * porque dirían "no hay nada" sin saberlo, o que esa consulta ya haya fallado.
 */
export function datosVigentes<T extends { total: number }>({
  data,
  isPlaceholderData,
  isError,
}: Consulta<T>) {
  return isPlaceholderData && (isError || data?.total === 0) ? undefined : data
}
