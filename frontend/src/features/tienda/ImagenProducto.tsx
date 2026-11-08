import { useState } from "react"

import { cn } from "@/lib/utils"

const RESPALDO = "/catalogo/sin-imagen.svg"

interface Props {
  src: string | null | undefined
  alt: string
  className?: string
}

/** Una imagen ausente o rota no debe dejar un hueco en la tienda. */
export function ImagenProducto({ src, alt, className }: Props) {
  const [rota, setRota] = useState<string | null>(null)

  return (
    <img
      src={!src || rota === src ? RESPALDO : src}
      alt={alt}
      loading="lazy"
      width={600}
      height={600}
      onError={() => setRota(src ?? null)}
      className={cn("aspect-square w-full object-cover", className)}
    />
  )
}
