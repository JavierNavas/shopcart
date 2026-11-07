import { lazy, type ReactNode } from "react"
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
const Categorias = lazy(() =>
  import("@/features/admin/Categorias").then((m) => ({ default: m.Categorias }))
)
const ProductoEditar = lazy(() =>
  import("@/features/admin/ProductoEditar").then((m) => ({
    default: m.ProductoEditar,
  }))
)
const ProductoNuevo = lazy(() =>
  import("@/features/admin/ProductoNuevo").then((m) => ({
    default: m.ProductoNuevo,
  }))
)
const Productos = lazy(() =>
  import("@/features/admin/Productos").then((m) => ({ default: m.Productos }))
)
const Inventario = lazy(() =>
  import("@/features/inventario/Inventario").then((m) => ({
    default: m.Inventario,
  }))
)
const Kardex = lazy(() =>
  import("@/features/inventario/Kardex").then((m) => ({ default: m.Kardex }))
)
const Bitacora = lazy(() =>
  import("@/features/administracion/Bitacora").then((m) => ({
    default: m.Bitacora,
  }))
)
const Cupones = lazy(() =>
  import("@/features/administracion/Cupones").then((m) => ({
    default: m.Cupones,
  }))
)
const Usuarios = lazy(() =>
  import("@/features/administracion/Usuarios").then((m) => ({
    default: m.Usuarios,
  }))
)
const Dashboard = lazy(() =>
  import("@/features/dashboard/Dashboard").then((m) => ({
    default: m.Dashboard,
  }))
)
const DetalleOperacion = lazy(() =>
  import("@/features/operacion/DetalleOperacion").then((m) => ({
    default: m.DetalleOperacion,
  }))
)
const PedidosPanel = lazy(() =>
  import("@/features/operacion/PedidosPanel").then((m) => ({
    default: m.PedidosPanel,
  }))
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
            ],
          })),
          {
            element: <RutaProtegida roles={["ADMIN"]} />,
            children: [
              { path: "panel/productos/nuevo", element: <ProductoNuevo /> },
              { path: "panel/productos/:id", element: <ProductoEditar /> },
            ],
          },
          {
            element: <RutaProtegida roles={["ADMIN", "OPERADOR"]} />,
            children: [
              { path: "panel/inventario/:id", element: <Kardex /> },
              { path: "panel/pedidos/:id", element: <DetalleOperacion /> },
            ],
          },
        ],
      },
    ],
  },
])
