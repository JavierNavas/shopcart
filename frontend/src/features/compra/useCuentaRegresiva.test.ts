import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useCuentaRegresiva } from "./useCuentaRegresiva"

describe("useCuentaRegresiva", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("descuenta desde lo que dijo el servidor, no desde el reloj local", () => {
    const recibidoEn = Date.now()
    const { result } = renderHook(() => useCuentaRegresiva(90, recibidoEn))
    expect(result.current).toBe(90)

    act(() => {
      vi.advanceTimersByTime(30_000)
    })

    expect(result.current).toBe(60)
  })

  it("se detiene en cero", () => {
    const recibidoEn = Date.now()
    const { result } = renderHook(() => useCuentaRegresiva(2, recibidoEn))

    act(() => {
      vi.advanceTimersByTime(10_000)
    })

    expect(result.current).toBe(0)
  })

  it("una respuesta nueva corrige la cuenta", () => {
    const { result, rerender } = renderHook(
      ({ segundos, recibidoEn }) => useCuentaRegresiva(segundos, recibidoEn),
      { initialProps: { segundos: 100, recibidoEn: Date.now() } }
    )

    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    rerender({ segundos: 40, recibidoEn: Date.now() })

    expect(result.current).toBe(40)
  })
})
