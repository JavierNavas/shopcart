import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "react-router"

import { clienteConsultas } from "@/app/consultas"
import { rutas } from "@/app/rutas"
import { SesionProvider } from "@/auth/SesionProvider"
import { Toaster } from "@/components/ui/toast"

export function App() {
  return (
    <QueryClientProvider client={clienteConsultas}>
      <SesionProvider>
        <Toaster>
          <RouterProvider router={rutas} />
        </Toaster>
      </SesionProvider>
    </QueryClientProvider>
  )
}

export default App
