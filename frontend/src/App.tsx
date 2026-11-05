import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "react-router"

import { clienteConsultas } from "@/app/consultas"
import { rutas } from "@/app/rutas"
import { SesionProvider } from "@/auth/SesionProvider"
import { Toaster } from "@/components/ui/sonner"

export function App() {
  return (
    <QueryClientProvider client={clienteConsultas}>
      <SesionProvider>
        <RouterProvider router={rutas} />
        <Toaster />
      </SesionProvider>
    </QueryClientProvider>
  )
}

export default App
