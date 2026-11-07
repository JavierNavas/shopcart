import { Plus, Power, PowerOff, UserCog } from "lucide-react"
import { useState } from "react"

import { mensajeDeError } from "@/api/errores"
import type { UsuarioAdmin } from "@/api/usuarios"
import { ETIQUETAS_ROL, ROLES, type Rol } from "@/auth/roles"
import { useSesion } from "@/auth/SesionProvider"
import { BuscadorTabla } from "@/components/comunes/BuscadorTabla"
import { Cargando } from "@/components/comunes/Cargando"
import { DataTable, type Columna } from "@/components/comunes/DataTable"
import { DialogoGuardando } from "@/components/comunes/DialogoGuardando"
import { FiltroOpciones } from "@/components/comunes/FiltroOpciones"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { datosVigentes } from "@/lib/datosVigentes"
import { formatearFecha } from "@/lib/formato"

import { USUARIOS_POR_PAGINA, type OrdenUsuarios } from "./filtrosUsuarios"
import { FormUsuario } from "./FormUsuario"
import { SelectorRol } from "./SelectorRol"
import {
  useCambiarEstadoUsuario,
  useCambiarRolUsuario,
  useCrearUsuario,
  useFiltrosUsuarios,
  useUsuarios,
} from "./useUsuarios"

const OPCIONES_ROL = ROLES.map((value) => ({
  value,
  label: ETIQUETAS_ROL[value],
}))

const OPCIONES_ESTADO = [
  { value: "true" as const, label: "Activos" },
  { value: "false" as const, label: "Inactivos" },
]

const nombreDe = ({ nombres, apellidos }: UsuarioAdmin) =>
  `${nombres} ${apellidos}`

const EstadoUsuario = ({ activo }: { activo: boolean }) => (
  <Badge variant={activo ? "secondary" : "outline"}>
    {activo ? "Activo" : "Inactivo"}
  </Badge>
)

const avisarFallo = (error: unknown) =>
  toast.add({
    title: "No se pudo guardar",
    description: mensajeDeError(error),
    type: "error",
  })

type Dialogo = "crear" | "rol" | "estado"

export function Usuarios() {
  const { usuario: yo } = useSesion()
  const { filtros, cambiar } = useFiltrosUsuarios()
  const usuarios = useUsuarios(filtros)
  const datos = datosVigentes(usuarios)
  const crear = useCrearUsuario()
  const cambiarEstado = useCambiarEstadoUsuario()
  const cambiarRol = useCambiarRolUsuario()
  // Separados: al cerrar, el contenido debe seguir igual durante la animación de salida.
  const [abierto, setAbierto] = useState<Dialogo>()
  const [elegido, setElegido] = useState<UsuarioAdmin>()
  const [rolNuevo, setRolNuevo] = useState<Rol>("CLIENTE")
  const cerrar = () => setAbierto(undefined)

  const abrirCon = (dialogo: Dialogo, usuario: UsuarioAdmin) => {
    setElegido(usuario)
    setRolNuevo(usuario.rol)
    setAbierto(dialogo)
  }

  const guardarEstado = () => {
    if (!elegido) return
    cambiarEstado.mutate(
      { idUsuario: elegido.idUsuario, activo: !elegido.activo },
      { onError: avisarFallo, onSettled: cerrar }
    )
  }

  const guardarRol = () => {
    if (!elegido) return
    cambiarRol.mutate(
      { idUsuario: elegido.idUsuario, rol: rolNuevo },
      { onError: avisarFallo, onSettled: cerrar }
    )
  }

  const columnas: Columna<UsuarioAdmin>[] = [
    {
      id: "nombres",
      titulo: "Nombre",
      ordenable: true,
      celda: (u) => (
        <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere] whitespace-normal">
          {nombreDe(u)}
          <span className="text-xs text-muted-foreground xl:hidden">
            {u.correo}
          </span>
          <span className="flex flex-wrap gap-1 sm:hidden">
            <Badge variant="outline">{ETIQUETAS_ROL[u.rol]}</Badge>
            <EstadoUsuario activo={u.activo} />
          </span>
        </div>
      ),
    },
    {
      id: "correo",
      titulo: "Correo",
      ordenable: true,
      soloPantallaAncha: true,
      celda: (u) => (
        <span className="[overflow-wrap:anywhere] whitespace-normal">
          {u.correo}
        </span>
      ),
    },
    {
      id: "rol",
      titulo: "Rol",
      soloEscritorio: true,
      celda: (u) => ETIQUETAS_ROL[u.rol],
    },
    {
      id: "estado",
      titulo: "Estado",
      soloEscritorio: true,
      celda: (u) => <EstadoUsuario activo={u.activo} />,
    },
    {
      id: "creadoEn",
      titulo: "Creado",
      ordenable: true,
      soloPantallaAncha: true,
      celda: (u) => formatearFecha(u.creadoEn),
    },
    {
      id: "acciones",
      titulo: "Acciones",
      derecha: true,
      // La propia cuenta no se toca aquí: quitarse el rol o desactivarse cierra la sesión de golpe.
      celda: (u) =>
        u.idUsuario === yo?.idUsuario ? (
          <Badge variant="outline">Tú</Badge>
        ) : (
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Cambiar rol de ${u.correo}`}
              onClick={() => abrirCon("rol", u)}
            >
              <UserCog />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${u.activo ? "Desactivar" : "Activar"} ${u.correo}`}
              onClick={() => abrirCon("estado", u)}
            >
              {u.activo ? <PowerOff /> : <Power />}
            </Button>
          </div>
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">Usuarios</h1>
        <Button onClick={() => setAbierto("crear")}>
          <Plus data-icon="inline-start" />
          Nuevo usuario
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <BuscadorTabla
          etiqueta="Buscar usuarios"
          placeholder="Buscar por nombre o correo"
          valor={filtros.q}
          alBuscar={(q) => cambiar({ q })}
        />
        <FiltroOpciones
          etiqueta="Filtrar por rol"
          todos="Todos los roles"
          opciones={OPCIONES_ROL}
          valor={filtros.rol}
          alCambiar={(rol) => cambiar({ rol })}
        />
        <FiltroOpciones
          etiqueta="Filtrar por estado"
          todos="Todos los estados"
          opciones={OPCIONES_ESTADO}
          valor={
            filtros.activo === undefined
              ? undefined
              : filtros.activo
                ? "true"
                : "false"
          }
          alCambiar={(valor) =>
            cambiar({
              activo: valor === undefined ? undefined : valor === "true",
            })
          }
        />
      </div>

      {usuarios.isFetching && !datos ? (
        <Cargando />
      ) : (
        <DataTable
          columnas={columnas}
          filas={datos?.items ?? []}
          idFila={(u) => u.idUsuario}
          page={datos?.page ?? filtros.page}
          pageSize={datos?.pageSize ?? USUARIOS_POR_PAGINA}
          total={datos?.total ?? 0}
          orden={{ columna: filtros.sort, direccion: filtros.order }}
          alOrdenar={(columna, order) =>
            cambiar({ sort: columna as OrdenUsuarios, order })
          }
          alCambiarPagina={(page) => cambiar({ page })}
          error={datos ? undefined : usuarios.error}
          reintentar={() => void usuarios.refetch()}
          tituloVacio="No hay usuarios con esos filtros"
        />
      )}

      <DialogoGuardando
        abierto={abierto === "crear"}
        guardando={crear.isPending}
        alCerrar={cerrar}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuevo usuario</DialogTitle>
          </DialogHeader>
          <FormUsuario
            crear={crear}
            alGuardar={() => {
              cerrar()
              toast.add({ title: "Usuario creado" })
            }}
            alCancelar={cerrar}
          />
        </DialogContent>
      </DialogoGuardando>

      <DialogoGuardando
        abierto={abierto === "rol"}
        guardando={cambiarRol.isPending}
        alCerrar={cerrar}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rol de {elegido && nombreDe(elegido)}</DialogTitle>
            <DialogDescription>
              Cambiar el rol cierra sus sesiones para que aplique de inmediato.
            </DialogDescription>
          </DialogHeader>
          <SelectorRol valor={rolNuevo} alCambiar={setRolNuevo} />
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={cambiarRol.isPending}
              onClick={cerrar}
            >
              Volver
            </Button>
            <Button
              disabled={cambiarRol.isPending || rolNuevo === elegido?.rol}
              onClick={guardarRol}
            >
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </DialogoGuardando>

      <DialogoGuardando
        abierto={abierto === "estado"}
        guardando={cambiarEstado.isPending}
        alCerrar={cerrar}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              ¿{elegido?.activo ? "Desactivar" : "Activar"} a{" "}
              {elegido && nombreDe(elegido)}?
            </DialogTitle>
            <DialogDescription>
              {elegido?.activo
                ? "Se cierran sus sesiones y ya no podrá entrar. Sus datos y pedidos se conservan."
                : "Podrá volver a entrar con su contraseña."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={cambiarEstado.isPending}
              onClick={cerrar}
            >
              Volver
            </Button>
            <Button disabled={cambiarEstado.isPending} onClick={guardarEstado}>
              {elegido?.activo ? "Sí, desactivar" : "Sí, activar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </DialogoGuardando>
    </div>
  )
}
