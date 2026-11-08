import { QueryClient } from "@tanstack/react-query"
import { isAxiosError } from "axios"

/** Una respuesta 4xx no va a cambiar al repetirla; solo vale reintentar fallas temporales. */
export function debeReintentar(intentos: number, error: unknown) {
  if (intentos >= 1) return false
  if (!isAxiosError(error)) return false
  return !error.response || error.response.status >= 500
}

export const clienteConsultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: debeReintentar,
      refetchOnWindowFocus: false,
    },
  },
})
