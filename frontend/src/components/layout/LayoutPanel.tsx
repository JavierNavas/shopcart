import { LogOut, Menu, Store } from "lucide-react"
import { Suspense, useState } from "react"
import { Link, NavLink, Outlet, useLocation } from "react-router"

import { opcionesPara, type Rol } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { useCerrarSesion } from "@/auth/useCerrarSesion"
import { Cargando } from "@/components/comunes/Cargando"
import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { LimiteError } from "@/components/comunes/LimiteError"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

const claseOpcion = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm",
    isActive ? "bg-white font-semibold text-(--azul)" : "hover:bg-white/15"
  )

function ContenidoMenu({ rol, alElegir }: { rol: Rol; alElegir?: () => void }) {
  const cerrarSesion = useCerrarSesion()

  return (
    <div className="flex h-full flex-col gap-1 bg-(--azul) p-3 text-white">
      <Link to="/" className="mx-auto mb-3" onClick={alElegir}>
        <img src="/logo.png" alt="Don Arturo" className="h-24 w-auto" />
      </Link>
      <nav aria-label="Menú del panel" className="flex flex-col gap-1">
        {opcionesPara(rol).map(
          ({ ruta, titulo, icono: Icono, conSubrutas }) => (
            <NavLink
              key={ruta}
              to={ruta}
              end={!conSubrutas}
              className={claseOpcion}
              onClick={alElegir}
            >
              <Icono className="size-4" />
              {titulo}
            </NavLink>
          )
        )}
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <Link
          to="/"
          className={claseOpcion({ isActive: false })}
          onClick={alElegir}
        >
          <Store className="size-4" />
          Ir a la tienda
        </Link>
        <button
          type="button"
          className={claseOpcion({ isActive: false })}
          onClick={() => void cerrarSesion()}
        >
          <LogOut className="size-4" />
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

function PantallaNoCargada() {
  return (
    <EstadoVacio
      titulo="No se pudo cargar esta pantalla"
      descripcion="Revisa tu conexión y vuelve a intentarlo."
      accion={
        <Button variant="outline" onClick={() => window.location.reload()}>
          Recargar
        </Button>
      }
    />
  )
}

export function LayoutPanel() {
  const { usuario } = useSesion()
  const { pathname } = useLocation()
  const [abierto, setAbierto] = useState(false)
  if (!usuario) return null

  return (
    <div className="grid min-h-svh grid-rows-[auto_1fr] md:grid-cols-[232px_1fr] md:grid-rows-none">
      <aside className="sticky top-0 hidden h-svh md:block">
        <ContenidoMenu rol={usuario.rol} />
      </aside>
      <header className="flex items-center justify-between bg-(--azul) px-3 py-2 text-white md:hidden">
        <img src="/logo.png" alt="Don Arturo" className="h-11 w-auto" />
        <Button
          variant="ghost"
          aria-label="Abrir menú"
          className="text-white hover:bg-white/15 hover:text-white"
          onClick={() => setAbierto(true)}
        >
          <Menu />
        </Button>
      </header>
      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent side="left" className="w-64 border-0 p-0">
          <SheetTitle className="sr-only">Menú del panel</SheetTitle>
          <ContenidoMenu rol={usuario.rol} alElegir={() => setAbierto(false)} />
        </SheetContent>
      </Sheet>
      <main className="min-w-0 p-4 md:p-6">
        <LimiteError key={pathname} alternativa={<PantallaNoCargada />}>
          <Suspense fallback={<Cargando />}>
            <Outlet />
          </Suspense>
        </LimiteError>
      </main>
    </div>
  )
}
