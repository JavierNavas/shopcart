const miles = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Formato fijo: el de `Intl` con moneda varía según el navegador. */
export const formatearPrecio = (monto: number) => `Q${miles.format(monto)}`
