import { Link } from "react-router"

import { puedeComprar } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { useCerrarSesion } from "@/auth/useCerrarSesion"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoError } from "@/components/comunes/EstadoError"
import { Button, buttonVariants } from "@/components/ui/button"
import { usePerfil } from "@/features/cuenta/usePerfil"

export function Cuenta() {
  const { usuario } = useSesion()
  const cerrarSesion = useCerrarSesion()
  const perfil = usePerfil()

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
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
      {puedeComprar(usuario?.rol) && (
        <nav aria-label="Mis compras" className="mt-6 flex flex-wrap gap-2">
          <Link to="/mis-pedidos" className={buttonVariants()}>
            Mis pedidos
          </Link>
          <Link
            to="/direcciones"
            className={buttonVariants({ variant: "outline" })}
          >
            Mis direcciones
          </Link>
        </nav>
      )}
      <Button
        variant="outline"
        className="mt-6"
        onClick={() => void cerrarSesion()}
      >
        Cerrar sesión
      </Button>
    </div>
  )
}
