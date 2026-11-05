import { Link } from "react-router"

import { Button } from "@/components/ui/button"

export function NoEncontrada() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-heading text-4xl font-bold">Esta página no existe</h1>
      <p className="mt-2 text-muted-foreground">
        Revisa la dirección o vuelve a la tienda para seguir comprando.
      </p>
      <Button className="mt-5" render={<Link to="/" />} nativeButton={false}>
        Volver a la tienda
      </Button>
    </main>
  )
}
