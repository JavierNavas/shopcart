import { describe, expect, it } from "vitest"

import {
  aConsultaBitacora,
  escribirFiltrosBitacora,
  leerFiltrosBitacora,
  REGISTROS_POR_PAGINA,
} from "./filtrosBitacora"

const leer = (texto: string) => leerFiltrosBitacora(new URLSearchParams(texto))

describe("filtros de la bitácora", () => {
  it("lee los filtros válidos", () => {
    expect(
      leer(
        "modulo=Cupones&accion=CREAR&desde=2026-11-01&hasta=2026-11-02&page=3"
      )
    ).toEqual({
      modulo: "Cupones",
      accion: "CREAR",
      desde: "2026-11-01",
      hasta: "2026-11-02",
      page: 3,
    })
  })

  it("ignora lo inválido", () => {
    expect(leer("modulo=Nada&accion=X&desde=ayer&page=-1")).toEqual({ page: 1 })
  })

  it("descarta el final si queda antes del inicio", () => {
    expect(leer("desde=2026-11-07&hasta=2026-11-01").hasta).toBeUndefined()
  })

  it("lo que escribe se lee igual", () => {
    const filtros = {
      modulo: "Pedidos" as const,
      accion: "ELIMINAR" as const,
      desde: "2026-11-01",
      hasta: "2026-11-02",
      page: 2,
    }
    expect(leerFiltrosBitacora(escribirFiltrosBitacora(filtros))).toEqual(
      filtros
    )
  })

  it("usa el día de la tienda e incluye el último día", () => {
    expect(
      aConsultaBitacora({ desde: "2026-11-01", hasta: "2026-11-30", page: 1 })
    ).toEqual({
      desde: "2026-11-01T00:00:00-06:00",
      hasta: "2026-12-01T00:00:00-06:00",
      page: 1,
      pageSize: REGISTROS_POR_PAGINA,
    })
  })
})
