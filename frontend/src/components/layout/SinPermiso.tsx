import { Link } from "react-router"

import { buttonVariants } from "@/components/ui/button"

export function SinPermiso() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-heading text-4xl font-bold">No tienes permiso</h1>
      <p className="mt-2 text-muted-foreground">
        Tu cuenta no puede abrir esta página. Si crees que debería, pídeselo a
        un administrador.
      </p>
      <Link to="/" className={buttonVariants({ className: "mt-5" })}>
        Volver a la tienda
      </Link>
    </main>
  )
}
