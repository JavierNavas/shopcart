import { useNavigate } from "react-router"

import { useSesion } from "@/auth/SesionProvider"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { Button } from "@/components/ui/button"
import { usePerfil } from "@/features/cuenta/usePerfil"

export function Cuenta() {
  const { salir } = useSesion()
  const navegar = useNavigate()
  const perfil = usePerfil()

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="mb-6 font-heading text-3xl font-bold">Mi cuenta</h1>
      {perfil.isPending && <Cargando />}
      {perfil.isError && (
        <EstadoError
          error={perfil.error}
          reintentar={() => void perfil.refetch()}
        />
      )}
      {perfil.isSuccess && (
        <>
          <p className="font-medium">
            {perfil.data.nombres} {perfil.data.apellidos}
          </p>
          <p className="text-muted-foreground">{perfil.data.correo}</p>
        </>
      )}
      <Button
        variant="outline"
        className="mt-6"
        onClick={() => void salir().then(() => navegar("/"))}
      >
        Cerrar sesión
      </Button>
    </main>
  )
}
