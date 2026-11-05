import { ChevronLeft, ChevronRight } from "lucide-react"
import { Link } from "react-router"

import { buttonVariants } from "@/components/ui/button"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination"

interface Props {
  pagina: number
  ultima: number
  enlaceA: (pagina: number) => string
}

const claseEnlace = buttonVariants({ variant: "outline" })

export function Paginacion({ pagina, ultima, enlaceA }: Props) {
  if (ultima <= 1) return null

  return (
    <Pagination aria-label="Paginación">
      <PaginationContent>
        {pagina > 1 && (
          <PaginationItem>
            <Link
              to={{ search: enlaceA(pagina - 1) }}
              aria-label="Página anterior"
              className={claseEnlace}
            >
              <ChevronLeft data-icon="inline-start" />
              Anterior
            </Link>
          </PaginationItem>
        )}
        <PaginationItem className="px-3 text-sm text-muted-foreground">
          Página {pagina} de {ultima}
        </PaginationItem>
        {pagina < ultima && (
          <PaginationItem>
            <Link
              to={{ search: enlaceA(pagina + 1) }}
              aria-label="Página siguiente"
              className={claseEnlace}
            >
              Siguiente
              <ChevronRight data-icon="inline-end" />
            </Link>
          </PaginationItem>
        )}
      </PaginationContent>
    </Pagination>
  )
}
