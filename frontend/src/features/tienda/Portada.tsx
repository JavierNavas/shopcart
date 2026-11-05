import { Button } from "@/components/ui/button"

export function Portada() {
  return (
    <main>
      <section className="bg-(--azul) text-white">
        <div className="mx-auto grid max-w-7xl md:grid-cols-[1fr_1.1fr]">
          <div className="px-4 py-8 md:py-10">
            <h1 className="font-heading text-4xl font-bold text-balance md:text-5xl">
              Lo que necesitas, también en línea
            </h1>
            <p className="mt-3 max-w-md">
              Pide desde tu teléfono y recíbelo en casa. Envío gratis desde
              Q250.
            </p>
            <Button size="lg" className="mt-5">
              Ver productos
            </Button>
          </div>
          <img
            src="/estacion.jpg"
            alt="Estación Don Arturo"
            className="hidden h-full max-h-72 w-full object-cover object-[50%_40%] md:block"
          />
        </div>
        <div className="cinta-marca" />
      </section>
    </main>
  )
}
