import {
  Boxes,
  ClipboardList,
  LayoutDashboard,
  Package,
  ScrollText,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react"

export type Rol = "ADMIN" | "OPERADOR" | "CLIENTE"

export interface OpcionPanel {
  ruta: string
  titulo: string
  icono: LucideIcon
  roles: Rol[]
}

// Una sola lista para el menú y para las rutas: lo que no se ve tampoco se puede abrir por URL.
export const OPCIONES_PANEL: OpcionPanel[] = [
  { ruta: "/panel", titulo: "Panel", icono: LayoutDashboard, roles: ["ADMIN"] },
  {
    ruta: "/panel/pedidos",
    titulo: "Pedidos",
    icono: ClipboardList,
    roles: ["ADMIN", "OPERADOR"],
  },
  {
    ruta: "/panel/productos",
    titulo: "Productos",
    icono: Package,
    roles: ["ADMIN"],
  },
  {
    ruta: "/panel/inventario",
    titulo: "Inventario",
    icono: Boxes,
    roles: ["ADMIN", "OPERADOR"],
  },
  { ruta: "/panel/cupones", titulo: "Cupones", icono: Tag, roles: ["ADMIN"] },
  {
    ruta: "/panel/usuarios",
    titulo: "Usuarios",
    icono: Users,
    roles: ["ADMIN"],
  },
  {
    ruta: "/panel/bitacora",
    titulo: "Bitácora",
    icono: ScrollText,
    roles: ["ADMIN"],
  },
]

export const opcionesPara = (rol: Rol) =>
  OPCIONES_PANEL.filter((opcion) => opcion.roles.includes(rol))

export const rutaInicial = (rol: Rol) =>
  rol === "CLIENTE" ? "/" : opcionesPara(rol)[0].ruta
