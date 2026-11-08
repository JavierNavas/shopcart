import { History, PackagePlus, SlidersHorizontal } from "lucide-react"
import { useId, useState } from "react"
import { Link, useLocation } from "react-router"

import type { ExistenciaVariante, TipoMovimiento } from "@/api/inventario"
import { BuscadorTabla } from "@/components/comunes/BuscadorTabla"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { DialogoGuardando } from "@/components/comunes/DialogoGuardando"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { toast } from "@/components/ui/toast"
import { datosVigentes } from "@/lib/datosVigentes"
import { ordenMostrado } from "@/lib/ordenUrl"

import {
  ORDEN_INICIAL_INVENTARIO,
  type OrdenInventario,
  VARIANTES_POR_PAGINA,
} from "./filtrosInventario"
import { FormMovimiento } from "./FormMovimiento"
import {
  useExistencias,
  useFiltrosInventario,
  useRegistrarMovimiento,
} from "./useInventario"
import { VerificacionKardex } from "./VerificacionKardex"

const TEXTOS: Record<
  TipoMovimiento,
  { titulo: string; aviso: string; ayuda: string }
> = {
  entrada: {
    titulo: "Registrar entrada",
    aviso: "Entrada registrada",
    ayuda: "Suma a la existencia física.",
  },
  ajuste: {
    titulo: "Ajustar existencia",
    aviso: "Ajuste registrado",
    ayuda: "Usa un número negativo para restar, por ejemplo -2.",
  },
}

interface Movimiento {
  tipo: TipoMovimiento
  variante: ExistenciaVariante
}

const vendible = ({ activa, productoActivo }: ExistenciaVariante) =>
  activa && productoActivo

export function Inventario() {
  const idAgotados = useId()
  const { search } = useLocation()
  const { filtros, cambiar } = useFiltrosInventario()
  const existencias = useExistencias(filtros)
  const datos = datosVigentes(existencias)
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [abierto, setAbierto] = useState(false)
  const [movimiento, setMovimiento] = useState<Movimiento>()
  // Aquí y no en el formulario: el diálogo no debe cerrarse a mitad de un guardado.
  const registrar = useRegistrarMovimiento()

  const abrir = (tipo: TipoMovimiento, variante: ExistenciaVariante) => {
    setMovimiento({ tipo, variante })
    setAbierto(true)
  }

  const columnas: Columna<ExistenciaVariante>[] = [
    {
      id: "producto",
      titulo: "Variante",
      ordenable: true,
      celda: (v) => (
        <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere] whitespace-normal">
          {v.producto}
          <span className="text-muted-foreground">{v.sku}</span>
          <span className="text-xs text-muted-foreground xl:hidden">
            Física {v.existenciaFisica} · Reservada {v.existenciaReservada}
          </span>
          {!vendible(v) && (
            <span className="sm:hidden">
              <Badge variant="outline">Inactiva</Badge>
            </span>
          )}
        </div>
      ),
    },
    {
      id: "fisica",
      titulo: "Física",
      soloPantallaAncha: true,
      celda: (v) => v.existenciaFisica,
    },
    {
      id: "reservada",
      titulo: "Reservada",
      soloPantallaAncha: true,
      celda: (v) => v.existenciaReservada,
    },
    {
      id: "existenciaDisponible",
      titulo: "Disponible",
      ordenable: true,
      celda: (v) => v.existenciaDisponible,
    },
    {
      id: "estado",
      titulo: "Estado",
      soloEscritorio: true,
      celda: (v) => (
        <Badge variant={vendible(v) ? "secondary" : "outline"}>
          {vendible(v) ? "Activa" : "Inactiva"}
        </Badge>
      ),
    },
    {
      id: "acciones",
      titulo: "Acciones",
      derecha: true,
      celda: (v) => (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Registrar entrada de ${v.sku}`}
            onClick={() => abrir("entrada", v)}
          >
            <PackagePlus />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Ajustar ${v.sku}`}
            onClick={() => abrir("ajuste", v)}
          >
            <SlidersHorizontal />
          </Button>
          <Link
            to={`/panel/inventario/${v.idVariante}`}
            state={{ filtros: search }}
            aria-label={`Ver kardex de ${v.sku}`}
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            <History />
          </Link>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-3xl font-bold">Inventario</h1>
      <VerificacionKardex />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <BuscadorTabla
          etiqueta="Buscar en inventario"
          placeholder="Buscar por producto o SKU"
          valor={filtros.q}
          alBuscar={(q) => cambiar({ q })}
        />
        <Field orientation="horizontal" className="sm:w-auto">
          <Checkbox
            id={idAgotados}
            checked={filtros.soloAgotados}
            onCheckedChange={(soloAgotados) => cambiar({ soloAgotados })}
          />
          <FieldLabel htmlFor={idAgotados}>Solo agotados</FieldLabel>
        </Field>
      </div>

      {existencias.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={columnas}
          filas={datos?.items ?? []}
          idFila={(v) => v.idVariante}
          page={datos?.page ?? filtros.page}
          pageSize={datos?.pageSize ?? VARIANTES_POR_PAGINA}
          total={datos?.total ?? 0}
          orden={ordenMostrado(filtros, ORDEN_INICIAL_INVENTARIO)}
          alOrdenar={(columna, order) =>
            cambiar({ sort: columna as OrdenInventario, order })
          }
          alCambiarPagina={(page) => cambiar({ page })}
          error={datos ? undefined : existencias.error}
          reintentar={() => void existencias.refetch()}
          tituloVacio="No hay variantes con esos filtros"
        />
      )}

      <DialogoGuardando
        abierto={abierto}
        guardando={registrar.isPending}
        alCerrar={() => setAbierto(false)}
      >
        <DialogContent>
          {movimiento && (
            <>
              <DialogHeader>
                <DialogTitle>{TEXTOS[movimiento.tipo].titulo}</DialogTitle>
                <DialogDescription>
                  {movimiento.variante.producto} · {movimiento.variante.sku}.{" "}
                  {TEXTOS[movimiento.tipo].ayuda}
                </DialogDescription>
              </DialogHeader>
              <FormMovimiento
                key={`${movimiento.tipo}-${movimiento.variante.idVariante}`}
                tipo={movimiento.tipo}
                variante={movimiento.variante}
                registrar={registrar}
                alGuardar={() => {
                  setAbierto(false)
                  toast.add({ title: TEXTOS[movimiento.tipo].aviso })
                }}
                alCancelar={() => setAbierto(false)}
              />
            </>
          )}
        </DialogContent>
      </DialogoGuardando>
    </div>
  )
}
