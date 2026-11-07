import { useQuery, useQueryClient } from "@tanstack/react-query"

import {
  actualizarDireccion,
  crearDireccion,
  eliminarDireccion,
  listarDirecciones,
  type DatosDireccion,
} from "@/api/direcciones"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

const CLAVE = ["direcciones"]

export const useDirecciones = () =>
  useQuery({
    queryKey: CLAVE,
    queryFn: listarDirecciones,
    networkMode: "always",
  })

export function useGuardarDireccion(idDireccion?: number) {
  const consultas = useQueryClient()

  return useMutacionUnica({
    mutationFn: (datos: DatosDireccion) =>
      idDireccion === undefined
        ? crearDireccion(datos)
        : actualizarDireccion(idDireccion, datos),
    onSuccess: () => consultas.invalidateQueries({ queryKey: CLAVE }),
  })
}

export function useEliminarDireccion() {
  const consultas = useQueryClient()

  return useMutacionUnica({
    mutationFn: eliminarDireccion,
    onSuccess: () => consultas.invalidateQueries({ queryKey: CLAVE }),
  })
}
