import type { DatosDireccion } from "@/api/direcciones"

export function TextoDireccion({ direccion }: { direccion: DatosDireccion }) {
  const { nombreRecibe, linea1, linea2, zona, municipio, departamento } =
    direccion

  return (
    <div className="min-w-0 text-sm break-words">
      <p className="font-medium">{nombreRecibe}</p>
      <p>{[linea1, linea2].filter(Boolean).join(", ")}</p>
      <p>
        {zona !== null && `Zona ${zona}, `}
        {municipio}, {departamento}
      </p>
      <p className="text-muted-foreground">Tel. {direccion.telefono}</p>
      {direccion.referencias && (
        <p className="text-muted-foreground">{direccion.referencias}</p>
      )}
    </div>
  )
}
