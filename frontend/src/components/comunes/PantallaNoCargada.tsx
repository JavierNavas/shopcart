import { EstadoVacio } from "@/components/comunes/EstadoVacio"
import { Button } from "@/components/ui/button"

// Cada navegador redacta distinto la falla al descargar un módulo diferido.
const DESCARGA_FALLIDA =
  /dynamically imported module|importing a module script failed/i

export function PantallaNoCargada({ error }: { error: unknown }) {
  const descarga =
    error instanceof Error && DESCARGA_FALLIDA.test(error.message)

  return (
    <EstadoVacio
      titulo={
        descarga
          ? "No se pudo cargar esta pantalla"
          : "Esta pantalla tuvo un problema"
      }
      descripcion={
        descarga
          ? "Revisa tu conexión y vuelve a intentarlo."
          : "Recarga la página. Si vuelve a pasar, avisa al administrador."
      }
      accion={
        <Button variant="outline" onClick={() => window.location.reload()}>
          Recargar
        </Button>
      }
    />
  )
}
