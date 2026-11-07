const miles = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const contarProductos = (cantidad: number) =>
  `${cantidad} ${cantidad === 1 ? "producto" : "productos"}`

export const contarArticulos = (cantidad: number) =>
  `${cantidad} ${cantidad === 1 ? "artículo" : "artículos"}`

/** Formato fijo: el de `Intl` con moneda varía según el navegador. */
export const formatearPrecio = (monto: number) => `Q${miles.format(monto)}`
