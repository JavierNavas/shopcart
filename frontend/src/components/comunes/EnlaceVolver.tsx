import { ChevronLeft } from "lucide-react"
import { Link } from "react-router"

export function EnlaceVolver({ a, texto }: { a: string; texto: string }) {
  return (
    <Link
      to={a}
      className="inline-flex items-center gap-1 self-start text-sm font-medium text-(--azul) underline-offset-4 hover:underline"
    >
      <ChevronLeft className="size-4" />
      {texto}
    </Link>
  )
}
