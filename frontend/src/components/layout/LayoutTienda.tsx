import { LayoutDashboard, Search, ShoppingBag, User } from "lucide-react"
import { useEffect } from "react"
import { Link, Outlet, useLocation } from "react-router"

import { rutaInicial } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const claseEnlace = buttonVariants({
  variant: "ghost",
  className: "text-white hover:bg-white/15 hover:text-white",
})

export function LayoutTienda() {
  const { usuario, cargando, saliendo, salidaTerminada } = useSesion()
  const { pathname } = useLocation()

  useEffect(() => {
    if (saliendo && pathname === "/") salidaTerminada()
  }, [saliendo, pathname, salidaTerminada])

  return (
    <div className="flex min-h-svh flex-col">
      <header className="bg-(--azul) text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <Link to="/">
            <img src="/logo.png" alt="Don Arturo" className="h-16 w-auto" />
          </Link>
          <div className="relative order-3 w-full md:order-none md:w-auto md:flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Buscar productos"
              className="bg-white pl-9 text-foreground"
              placeholder="Buscar por nombre o SKU"
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            {usuario && usuario.rol !== "CLIENTE" && (
              <Link to={rutaInicial(usuario.rol)} className={claseEnlace}>
                <LayoutDashboard />
                <span className="hidden md:inline">Panel</span>
              </Link>
            )}
            {!cargando && (
              <Link
                to={usuario ? "/cuenta" : "/entrar"}
                aria-label={usuario ? "Mi cuenta" : "Entrar"}
                className={claseEnlace}
              >
                <User />
                <span className="hidden md:inline">
                  {usuario ? "Mi cuenta" : "Entrar"}
                </span>
              </Link>
            )}
            <Button>
              <ShoppingBag />
              Carrito
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
