import { useEffect, useState } from "react"

/** Parte de lo que dijo el servidor: el reloj del equipo puede estar mal, y solo mide lo transcurrido. */
export function useCuentaRegresiva(segundos: number, recibidoEn: number) {
  const [ahora, setAhora] = useState(recibidoEn)

  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(reloj)
  }, [])

  const transcurridos = Math.max(0, (ahora - recibidoEn) / 1000)
  return Math.max(0, Math.ceil(segundos - transcurridos))
}
