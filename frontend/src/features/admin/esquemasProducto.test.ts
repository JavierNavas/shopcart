import { describe, expect, it } from "vitest"

import {
  esquemaProductoEdicion,
  esquemaProductoNuevo,
  esquemaPrecioVariante,
  esquemaVarianteNueva,
  repartirErrores,
  type FormularioProductoNuevo,
} from "./esquemasProducto"

const variante = (
  cambios: Partial<FormularioProductoNuevo["variantes"][number]> = {}
) => ({
  sku: "CAM-01",
  precio: "100.50",
  existenciaInicial: "",
  atributos: [],
  ...cambios,
})

const producto = (
  cambios: Partial<FormularioProductoNuevo> = {}
): FormularioProductoNuevo => ({
  idCategoria: "2",
  nombre: "Camisa",
  descripcion: "",
  imagenes: [],
  variantes: [variante()],
  ...cambios,
})

const primerError = (datos: FormularioProductoNuevo) =>
  esquemaProductoNuevo.safeParse(datos).error?.issues[0]

describe("formulario de producto nuevo", () => {
  it("convierte el formulario al cuerpo que pide el API", () => {
    expect(
      esquemaProductoNuevo.parse(
        producto({
          imagenes: [{ url: "/catalogo/ropa.svg" }],
          variantes: [
            variante({
              existenciaInicial: "5",
              atributos: [{ nombre: "Talla", valor: "M" }],
            }),
          ],
        })
      )
    ).toEqual({
      idCategoria: 2,
      nombre: "Camisa",
      descripcion: null,
      imagenes: ["/catalogo/ropa.svg"],
      variantes: [
        {
          sku: "CAM-01",
          precio: 100.5,
          existenciaInicial: 5,
          atributos: { Talla: "M" },
        },
      ],
    })
  })

  it("sin existencia ni atributos no los envía", () => {
    const { variantes } = esquemaProductoNuevo.parse(producto())

    expect(variantes[0]).toEqual({ sku: "CAM-01", precio: 100.5 })
  })

  it("pide categoría", () => {
    expect(primerError(producto({ idCategoria: "" }))?.message).toBe(
      "Elige una categoría"
    )
  })

  it.each([
    ["", "Escribe el precio"],
    ["0", "Debe ser mayor que cero"],
    ["abc", "Escribe un monto con máximo 2 decimales"],
    ["12.345", "Escribe un monto con máximo 2 decimales"],
    ["-5", "Escribe un monto con máximo 2 decimales"],
    ["2000000000", "Monto demasiado grande"],
  ])("rechaza el precio %j", (precio, mensaje) => {
    expect(
      primerError(producto({ variantes: [variante({ precio })] }))
    ).toEqual(expect.objectContaining({ message: mensaje }))
  })

  it("rechaza un SKU con espacios o acentos, como el API", () => {
    expect(
      primerError(producto({ variantes: [variante({ sku: "CAMÍ 01" })] }))
        ?.message
    ).toContain("SKU")
  })

  it("marca el SKU repetido en la variante que lo repite, sin distinguir mayúsculas", () => {
    const error = primerError(
      producto({
        variantes: [variante(), variante({ sku: "cam-01" })],
      })
    )

    expect(error?.message).toBe("Este SKU está repetido")
    expect(error?.path).toEqual(["variantes", 1, "sku"])
  })

  it("no deja repetir un atributo dentro de una variante", () => {
    const error = primerError(
      producto({
        variantes: [
          variante({
            atributos: [
              { nombre: "Talla", valor: "M" },
              { nombre: "talla", valor: "L" },
            ],
          }),
        ],
      })
    )

    expect(error?.message).toBe("Este atributo está repetido")
    expect(error?.path).toEqual(["variantes", 0, "atributos", 1, "nombre"])
  })

  it("rechaza una existencia que no es un entero", () => {
    expect(
      primerError(
        producto({ variantes: [variante({ existenciaInicial: "1.5" })] })
      )?.message
    ).toBe("Escribe un número entero")
  })

  it.each(["/otra/ruta.png", "ftp://x.com/a.png", "/catalogo/../a.png", ""])(
    "rechaza la imagen %j",
    (url) => {
      expect(primerError(producto({ imagenes: [{ url }] }))?.message).toBe(
        "Debe ser una URL http(s) o una ruta bajo /catalogo/"
      )
    }
  )

  it("acepta una imagen con URL completa", () => {
    expect(
      esquemaProductoNuevo.parse(
        producto({ imagenes: [{ url: "https://x.com/a.png" }] })
      ).imagenes
    ).toEqual(["https://x.com/a.png"])
  })
})

describe("formulario de edición de producto", () => {
  it("envía el estado y las imágenes, sin variantes", () => {
    expect(
      esquemaProductoEdicion.parse({
        idCategoria: "2",
        nombre: " Camisa ",
        descripcion: "Azul",
        activo: false,
        imagenes: [],
      })
    ).toEqual({
      idCategoria: 2,
      nombre: "Camisa",
      descripcion: "Azul",
      activo: false,
      imagenes: [],
    })
  })
})

describe("variante de un producto existente", () => {
  it("el precio se convierte a número", () => {
    expect(esquemaPrecioVariante.parse({ precio: "120.50" })).toEqual({
      precio: 120.5,
    })
  })

  it("rechaza un precio en cero o con tres decimales", () => {
    expect(esquemaPrecioVariante.safeParse({ precio: "0" }).success).toBe(false)
    expect(esquemaPrecioVariante.safeParse({ precio: "1.234" }).success).toBe(
      false
    )
  })

  it("una variante nueva sale con la forma que pide el API", () => {
    expect(
      esquemaVarianteNueva.parse({
        variantes: [
          variante({
            existenciaInicial: "3",
            atributos: [{ nombre: "Talla", valor: "L" }],
          }),
        ],
      })
    ).toEqual({
      sku: "CAM-01",
      precio: 100.5,
      existenciaInicial: 3,
      atributos: { Talla: "L" },
    })
  })

  it("un atributo repetido se marca en su fila", () => {
    const { error } = esquemaVarianteNueva.safeParse({
      variantes: [
        variante({
          atributos: [
            { nombre: "Talla", valor: "M" },
            { nombre: "talla", valor: "L" },
          ],
        }),
      ],
    })

    expect(error?.issues[0].path).toEqual([
      "variantes",
      0,
      "atributos",
      1,
      "nombre",
    ])
  })
})

describe("errores que devuelve el API", () => {
  it("cada detalle va al campo que lo muestra", () => {
    expect(
      repartirErrores({
        nombre: "Muy largo",
        "imagenes.0": "Inválida",
        "variantes.1.sku": "Inválido",
      })
    ).toEqual({
      campos: [
        ["nombre", "Muy largo"],
        ["imagenes.0.url", "Inválida"],
        ["variantes.1.sku", "Inválido"],
      ],
      completo: true,
    })
  })

  it("un detalle sin campo en pantalla pide el aviso general", () => {
    expect(
      repartirErrores({
        nombre: "Muy largo",
        "variantes.0.atributos.Talla": "Muy largo",
      })
    ).toEqual({ campos: [["nombre", "Muy largo"]], completo: false })
  })

  it("sin detalles también pide el aviso general", () => {
    expect(repartirErrores({})).toEqual({ campos: [], completo: false })
  })
})
