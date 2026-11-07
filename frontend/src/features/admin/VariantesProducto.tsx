import { Pencil, Plus, Power, PowerOff } from "lucide-react"
import { useState } from "react"

import type { ProductoAdmin, VarianteAdmin } from "@/api/adminCatalogo"
import { mensajeDeError } from "@/api/errores"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { formatearPrecio } from "@/lib/formato"

import { FormPrecioVariante, FormVarianteNueva } from "./FormVariante"
import { useCambiarEstadoVariante } from "./useProductosAdmin"

const textoAtributos = ({ atributos }: VarianteAdmin) =>
  Object.entries(atributos)
    .map(([nombre, valor]) => `${nombre}: ${valor}`)
    .join(" · ")

const EstadoVariante = ({ activa }: { activa: boolean }) => (
  <Badge variant={activa ? "secondary" : "outline"}>
    {activa ? "Activa" : "Inactiva"}
  </Badge>
)

interface AccionesProps {
  idProducto: number
  variante: VarianteAdmin
  alCambiarPrecio: (variante: VarianteAdmin) => void
}

function Acciones({ idProducto, variante, alCambiarPrecio }: AccionesProps) {
  const actualizar = useCambiarEstadoVariante(idProducto)
  const { sku, activa } = variante

  return (
    <div className="flex justify-end">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Cambiar precio de ${sku}`}
        onClick={() => alCambiarPrecio(variante)}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${activa ? "Desactivar" : "Activar"} ${sku}`}
        disabled={actualizar.isPending}
        onClick={() =>
          actualizar.mutate(variante, {
            onError: (error) =>
              toast.add({
                title: "No se pudo cambiar el estado",
                description: mensajeDeError(error),
                type: "error",
              }),
          })
        }
      >
        {activa ? <PowerOff /> : <Power />}
      </Button>
    </div>
  )
}

export function VariantesProducto({ producto }: { producto: ProductoAdmin }) {
  const { idProducto, variantes } = producto
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [cambiandoPrecio, setCambiandoPrecio] = useState(false)
  const [conPrecio, setConPrecio] = useState<VarianteAdmin>()
  const [agregando, setAgregando] = useState(false)

  const abrirPrecio = (variante: VarianteAdmin) => {
    setConPrecio(variante)
    setCambiandoPrecio(true)
  }

  const columnas: Columna<VarianteAdmin>[] = [
    {
      id: "variante",
      titulo: "Variante",
      celda: (v) => (
        <div className="flex flex-col items-start gap-1 whitespace-normal">
          <span className="font-medium break-all">{v.sku}</span>
          <span className="text-muted-foreground">{textoAtributos(v)}</span>
          <span className="sm:hidden">
            <EstadoVariante activa={v.activa} />
          </span>
        </div>
      ),
    },
    {
      id: "precio",
      titulo: "Precio",
      celda: (v) => formatearPrecio(v.precio),
    },
    {
      id: "disponible",
      titulo: "Disponible",
      soloEscritorio: true,
      celda: (v) => v.existenciaDisponible,
    },
    {
      id: "estado",
      titulo: "Estado",
      soloEscritorio: true,
      celda: (v) => <EstadoVariante activa={v.activa} />,
    },
    {
      id: "acciones",
      titulo: "Acciones",
      derecha: true,
      celda: (v) => (
        <Acciones
          idProducto={idProducto}
          variante={v}
          alCambiarPrecio={abrirPrecio}
        />
      ),
    },
  ]

  return (
    <section className="mt-6 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-bold">Variantes</h2>
        <Button variant="outline" onClick={() => setAgregando(true)}>
          <Plus data-icon="inline-start" />
          Agregar variante
        </Button>
      </div>

      <DataTable
        columnas={columnas}
        filas={variantes}
        idFila={(v) => v.idVariante}
        page={1}
        pageSize={Math.max(variantes.length, 1)}
        total={variantes.length}
        alCambiarPagina={() => {}}
        tituloVacio="Este producto no tiene variantes"
      />

      <Dialog open={cambiandoPrecio} onOpenChange={setCambiandoPrecio}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cambiar precio</DialogTitle>
            <DialogDescription>
              {conPrecio?.sku}. Los pedidos ya hechos conservan su precio; los
              carritos pasan al nuevo.
            </DialogDescription>
          </DialogHeader>
          {conPrecio && (
            <FormPrecioVariante
              key={`${conPrecio.idVariante}-${conPrecio.versionEdicion}`}
              variante={conPrecio}
              alGuardar={() => setCambiandoPrecio(false)}
              alCancelar={() => setCambiandoPrecio(false)}
              alCargarReciente={() =>
                setConPrecio(
                  variantes.find((v) => v.idVariante === conPrecio.idVariante)
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={agregando} onOpenChange={setAgregando}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agregar variante</DialogTitle>
          </DialogHeader>
          <FormVarianteNueva
            idProducto={idProducto}
            alGuardar={() => setAgregando(false)}
            alCancelar={() => setAgregando(false)}
          />
        </DialogContent>
      </Dialog>
    </section>
  )
}
