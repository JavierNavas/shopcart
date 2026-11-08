import {
  Boxes,
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  Package,
  ScrollText,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react"

export const ROLES = ["CLIENTE", "OPERADOR", "ADMIN"] as const

export type Rol = (typeof ROLES)[number]

export const ETIQUETAS_ROL: Record<Rol, string> = {
  CLIENTE: "Cliente",
  OPERADOR: "Operador",
  ADMIN: "Administrador",
}

export interface OpcionPanel {
  ruta: string
  titulo: string
  icono: LucideIcon
  roles: Rol[]
  /** Tiene pantallas propias debajo de `ruta`, a las que se puede volver tras iniciar sesión. */
  conSubrutas?: boolean
}

// Una sola lista para el menú y para las rutas: lo que no se ve tampoco se puede abrir por URL.
export const OPCIONES_PANEL: OpcionPanel[] = [
  { ruta: "/panel", titulo: "Panel", icono: LayoutDashboard, roles: ["ADMIN"] },
  {
    ruta: "/panel/pedidos",
    conSubrutas: true,
    titulo: "Pedidos",
    icono: ClipboardList,
    roles: ["ADMIN", "OPERADOR"],
  },
  {
    ruta: "/panel/productos",
    conSubrutas: true,
    titulo: "Productos",
    icono: Package,
    roles: ["ADMIN"],
  },
  {
    ruta: "/panel/categorias",
    titulo: "Categorías",
    icono: FolderTree,
    roles: ["ADMIN"],
  },
  {
    ruta: "/panel/inventario",
    conSubrutas: true,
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

/** Comprar es de clientes e invitados: al personal interno el API le responde 403. */
export const puedeComprar = (rol?: Rol) => !rol || rol === "CLIENTE"

const RUTAS_DE_COMPRA = [
  "/carrito",
  "/checkout",
  "/direcciones",
  "/mis-pedidos",
]

const esRutaDeCompra = (ruta: string) =>
  RUTAS_DE_COMPRA.some((r) => ruta === r || ruta.startsWith(`${r}/`))

export const rutaInicial = (rol: Rol) =>
  rol === "CLIENTE" ? "/" : opcionesPara(rol)[0].ruta

/** Un destino guardado puede ser de otra cuenta: solo se respeta si este rol puede abrirlo. */
export function destinoTrasEntrar(rol: Rol, desde?: string) {
  if (!desde) return rutaInicial(rol)
  const ruta = desde.split("?")[0]
  const opcion = OPCIONES_PANEL.find(
    (o) => o.ruta === ruta || (o.conSubrutas && ruta.startsWith(`${o.ruta}/`))
  )
  if (esRutaDeCompra(ruta) && !puedeComprar(rol)) return rutaInicial(rol)
  const soloPanel = ruta.startsWith("/panel")
  if (soloPanel && !opcion?.roles.includes(rol)) return rutaInicial(rol)
  return desde
}
