import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { MemoryRouter } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useFiltrosDashboard } from "./useDashboard"

const conRuta = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>{children}</MemoryRouter>
)

afterEach(() => {
  vi.useRealTimers()
})

describe("periodo del dashboard", () => {
  it("una pestaña abierta pasa al día nuevo sin recargar", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-07T18:00:00Z"))
    const { result, rerender } = renderHook(useFiltrosDashboard, {
      wrapper: conRuta,
    })
    expect(result.current.periodo.hasta).toBe("2026-11-07")

    vi.setSystemTime(new Date("2026-11-08T18:00:00Z"))
    rerender()

    expect(result.current.periodo.hasta).toBe("2026-11-08")
  })
})
