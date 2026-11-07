import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useMemo } from "react"
import { useSearchParams } from "react-router"

import {
  cambiarEstadoUsuario,
  cambiarRolUsuario,
  crearUsuario,
  listarUsuarios,
  type DatosUsuario,
} from "@/api/usuarios"
import type { Rol } from "@/auth/roles"
import { useMutacionUnica } from "@/lib/useMutacionUnica"

import {
  aConsultaUsuarios,
  escribirFiltrosUsuarios,
  leerFiltrosUsuarios,
  type FiltrosUsuarios,
} from "./filtrosUsuarios"

const CLAVE = ["usuarios"]

export const useUsuarios = (filtros: FiltrosUsuarios) =>
  useQuery({
    queryKey: [...CLAVE, filtros],
    queryFn: () => listarUsuarios(aConsultaUsuarios(filtros)),
    placeholderData: keepPreviousData,
    networkMode: "always",
  })

/** Los filtros viven en la URL. Cambiar uno cambia los resultados, por eso vuelve a la primera página. */
export function useFiltrosUsuarios() {
  const [params, setParams] = useSearchParams()
  const filtros = useMemo(() => leerFiltrosUsuarios(params), [params])

  return {
    filtros,
    cambiar: (cambios: Partial<FiltrosUsuarios>) =>
      setParams(escribirFiltrosUsuarios({ ...filtros, page: 1, ...cambios })),
  }
}

function useRefrescarUsuarios() {
  const consultas = useQueryClient()
  return () => consultas.invalidateQueries({ queryKey: CLAVE })
}

// También al fallar: si otra persona lo cambió, o se perdió la respuesta, hay que mostrar lo vigente.
export function useCrearUsuario() {
  const refrescar = useRefrescarUsuarios()

  return useMutacionUnica({
    mutationFn: (datos: DatosUsuario) => crearUsuario(datos),
    onSettled: () => refrescar(),
  })
}

export function useCambiarEstadoUsuario() {
  const refrescar = useRefrescarUsuarios()

  return useMutacionUnica({
    mutationFn: ({
      idUsuario,
      activo,
    }: {
      idUsuario: number
      activo: boolean
    }) => cambiarEstadoUsuario(idUsuario, activo),
    onSettled: () => refrescar(),
  })
}

export function useCambiarRolUsuario() {
  const refrescar = useRefrescarUsuarios()

  return useMutacionUnica({
    mutationFn: ({ idUsuario, rol }: { idUsuario: number; rol: Rol }) =>
      cambiarRolUsuario(idUsuario, rol),
    onSettled: () => refrescar(),
  })
}
