import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "react-router"

import { clienteConsultas } from "@/app/consultas"
import { rutas } from "@/app/rutas"

export function App() {
  return (
    <QueryClientProvider client={clienteConsultas}>
      <RouterProvider router={rutas} />
    </QueryClientProvider>
  )
}

export default App
