import { cliente } from "@/api/cliente"

export interface DatosDireccion {
  nombreRecibe: string
  linea1: string
  linea2: string | null
  zona: number | null
  municipio: string
  departamento: string
  telefono: string
  referencias: string | null
}

/** La que viene dentro de un checkout o un pedido es una copia: no trae id. */
export interface Direccion extends DatosDireccion {
  idDireccion: number
}

export async function listarDirecciones() {
  const { data } = await cliente.get<{ items: Direccion[] }>("/direcciones")
  return data.items
}

export async function crearDireccion(datos: DatosDireccion) {
  const { data } = await cliente.post<{ direccion: Direccion }>(
    "/direcciones",
    datos
  )
  return data.direccion
}

export async function actualizarDireccion(
  idDireccion: number,
  datos: DatosDireccion
) {
  const { data } = await cliente.put<{ direccion: Direccion }>(
    `/direcciones/${idDireccion}`,
    datos
  )
  return data.direccion
}

export async function eliminarDireccion(idDireccion: number) {
  await cliente.delete(`/direcciones/${idDireccion}`)
}
