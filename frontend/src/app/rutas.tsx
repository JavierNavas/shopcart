import type { ReactNode } from "react"
import { createBrowserRouter, Navigate } from "react-router"

import { OPCIONES_PANEL, rutaInicial } from "@/auth/roles"
import { RutaProtegida } from "@/auth/RutaProtegida"
import { useSesion } from "@/auth/SesionProvider"
import { EnConstruccion } from "@/components/layout/EnConstruccion"
import { LayoutPanel } from "@/components/layout/LayoutPanel"
import { LayoutTienda } from "@/components/layout/LayoutTienda"
import { NoEncontrada } from "@/components/layout/NoEncontrada"
import { Categorias } from "@/features/admin/Categorias"
import { ProductoEditar } from "@/features/admin/ProductoEditar"
import { ProductoNuevo } from "@/features/admin/ProductoNuevo"
import { Productos } from "@/features/admin/Productos"
import { Carrito } from "@/features/carrito/Carrito"
import { DetallePedido } from "@/features/compra/DetallePedido"
import { Direcciones } from "@/features/compra/Direcciones"
import { Entrega } from "@/features/compra/Entrega"
import { MisPedidos } from "@/features/compra/MisPedidos"
import { Pago } from "@/features/compra/Pago"
import { Cuenta } from "@/features/cuenta/Cuenta"
import { Inventario } from "@/features/inventario/Inventario"
import { Kardex } from "@/features/inventario/Kardex"
import { Bitacora } from "@/features/administracion/Bitacora"
import { Cupones } from "@/features/administracion/Cupones"
import { Usuarios } from "@/features/administracion/Usuarios"
import { Dashboard } from "@/features/dashboard/Dashboard"
import { DetalleOperacion } from "@/features/operacion/DetalleOperacion"
import { PedidosPanel } from "@/features/operacion/PedidosPanel"
import { Entrar } from "@/features/sesion/Entrar"
import { Registro } from "@/features/sesion/Registro"
import { Catalogo } from "@/features/tienda/Catalogo"
import { Detalle } from "@/features/tienda/Detalle"
import { Portada } from "@/features/tienda/Portada"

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
