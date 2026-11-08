import { lazy, type ComponentType, type ReactNode } from "react"
import { createBrowserRouter, Navigate } from "react-router"

import { OPCIONES_PANEL, rutaInicial } from "@/auth/roles"
import { RutaProtegida } from "@/auth/RutaProtegida"
import { useSesion } from "@/auth/SesionProvider"
import { EnConstruccion } from "@/components/layout/EnConstruccion"
import { LayoutPanel } from "@/components/layout/LayoutPanel"
import { LayoutTienda } from "@/components/layout/LayoutTienda"
import { NoEncontrada } from "@/components/layout/NoEncontrada"
import { Carrito } from "@/features/carrito/Carrito"
import { DetallePedido } from "@/features/compra/DetallePedido"
import { Direcciones } from "@/features/compra/Direcciones"
import { Entrega } from "@/features/compra/Entrega"
import { MisPedidos } from "@/features/compra/MisPedidos"
import { Pago } from "@/features/compra/Pago"
import { Cuenta } from "@/features/cuenta/Cuenta"
import { Entrar } from "@/features/sesion/Entrar"
import { Registro } from "@/features/sesion/Registro"
import { Catalogo } from "@/features/tienda/Catalogo"
import { Detalle } from "@/features/tienda/Detalle"
import { Portada } from "@/features/tienda/Portada"

// El panel va en bloques aparte: quien solo compra no descarga su código.
function diferida<Modulo, Nombre extends keyof Modulo>(
  cargar: () => Promise<Modulo>,
  nombre: Nombre
) {
  return lazy(() =>
    cargar().then((m) => ({ default: m[nombre] as ComponentType }))
  )
}

const Categorias = diferida(
  () => import("@/features/admin/Categorias"),
  "Categorias"
)
const ProductoEditar = diferida(
  () => import("@/features/admin/ProductoEditar"),
  "ProductoEditar"
)
const ProductoNuevo = diferida(
  () => import("@/features/admin/ProductoNuevo"),
  "ProductoNuevo"
)
const Productos = diferida(
  () => import("@/features/admin/Productos"),
  "Productos"
)
const Inventario = diferida(
  () => import("@/features/inventario/Inventario"),
  "Inventario"
)
const Kardex = diferida(() => import("@/features/inventario/Kardex"), "Kardex")
const Bitacora = diferida(
  () => import("@/features/administracion/Bitacora"),
  "Bitacora"
)
const Cupones = diferida(
  () => import("@/features/administracion/Cupones"),
  "Cupones"
)
const Usuarios = diferida(
  () => import("@/features/administracion/Usuarios"),
  "Usuarios"
)
const Dashboard = diferida(
  () => import("@/features/dashboard/Dashboard"),
  "Dashboard"
)
const DetalleOperacion = diferida(
  () => import("@/features/operacion/DetalleOperacion"),
  "DetalleOperacion"
)
const PedidosPanel = diferida(
  () => import("@/features/operacion/PedidosPanel"),
  "PedidosPanel"
)

const [, ...pantallas] = OPCIONES_PANEL

const PANTALLAS: Record<string, ReactNode> = {
  "/panel/categorias": <Categorias />,
  "/panel/cupones": <Cupones />,
  "/panel/bitacora": <Bitacora />,
  "/panel/inventario": <Inventario />,
  "/panel/pedidos": <PedidosPanel />,
  "/panel/usuarios": <Usuarios />,
  "/panel/productos": <Productos />,
}

// Las subrutas heredan los roles de su pantalla en OPCIONES_PANEL: no se repiten aquí.
const SUBRUTAS: Record<string, { path: string; element: ReactNode }[]> = {
  "/panel/productos": [
    { path: "panel/productos/nuevo", element: <ProductoNuevo /> },
    { path: "panel/productos/:id", element: <ProductoEditar /> },
  ],
  "/panel/inventario": [{ path: "panel/inventario/:id", element: <Kardex /> }],
  "/panel/pedidos": [
    { path: "panel/pedidos/:id", element: <DetalleOperacion /> },
  ],
}

// El dashboard es solo del administrador; el operador entra directo a sus pedidos.
function InicioPanel() {
  const { usuario } = useSesion()
  if (usuario?.rol === "OPERADOR") {
    return <Navigate to={rutaInicial(usuario.rol)} replace />
  }
  return <Dashboard />
}

export const rutas = createBrowserRouter([
  {
    element: <LayoutTienda />,
    children: [
      { index: true, element: <Portada /> },
      { path: "productos", element: <Catalogo /> },
      { path: "productos/:id", element: <Detalle /> },
      { path: "carrito", element: <Carrito /> },
      { path: "entrar", element: <Entrar /> },
      { path: "registro", element: <Registro /> },
      {
        element: <RutaProtegida />,
        children: [{ path: "cuenta", element: <Cuenta /> }],
      },
      {
        element: <RutaProtegida roles={["CLIENTE"]} />,
        children: [
          { path: "direcciones", element: <Direcciones /> },
          { path: "checkout", element: <Entrega /> },
          { path: "checkout/:id", element: <Pago /> },
          { path: "mis-pedidos", element: <MisPedidos /> },
          { path: "mis-pedidos/:id", element: <DetallePedido /> },
        ],
      },
      { path: "*", element: <NoEncontrada /> },
    ],
  },
  {
    element: <RutaProtegida roles={["ADMIN", "OPERADOR"]} />,
    children: [
      {
        element: <LayoutPanel />,
        children: [
          { path: "panel", element: <InicioPanel /> },
          ...pantallas.map(({ ruta, roles, titulo }) => ({
            element: <RutaProtegida roles={roles} />,
            children: [
              {
                path: ruta,
                element: PANTALLAS[ruta] ?? <EnConstruccion titulo={titulo} />,
              },
              ...(SUBRUTAS[ruta] ?? []),
            ],
          })),
        ],
      },
    ],
  },
])
