import { FiltroOpciones } from "@/components/comunes/FiltroOpciones"

const OPCIONES = [
  { value: "true" as const, label: "Activos" },
  { value: "false" as const, label: "Inactivos" },
]

interface Props {
  valor?: boolean
  alCambiar: (activo: boolean | undefined) => void
}

export function FiltroActivo({ valor, alCambiar }: Props) {
  return (
    <FiltroOpciones
      etiqueta="Filtrar por estado"
      todos="Todos los estados"
      opciones={OPCIONES}
      valor={valor === undefined ? undefined : valor ? "true" : "false"}
      alCambiar={(opcion) =>
        alCambiar(opcion === undefined ? undefined : opcion === "true")
      }
    />
  )
}
