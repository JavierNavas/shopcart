import { useQuery } from "@tanstack/react-query"

import { obtenerPerfil } from "@/api/sesion"

export const usePerfil = () =>
  useQuery({ queryKey: ["perfil"], queryFn: obtenerPerfil })
