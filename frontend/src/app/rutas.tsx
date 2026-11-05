import { createBrowserRouter } from "react-router"

import { LayoutTienda } from "@/components/layout/LayoutTienda"
import { NoEncontrada } from "@/components/layout/NoEncontrada"
import { Portada } from "@/features/tienda/Portada"

export const rutas = createBrowserRouter([
  {
    element: <LayoutTienda />,
    children: [
      { index: true, element: <Portada /> },
      { path: "*", element: <NoEncontrada /> },
    ],
  },
])
