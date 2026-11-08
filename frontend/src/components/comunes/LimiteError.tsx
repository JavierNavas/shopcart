import { Component, type ReactNode } from "react"

interface Props {
  alternativa: ReactNode | ((error: unknown) => ReactNode)
  children: ReactNode
}

/** Contiene el fallo de una parte de la pantalla, como un bloque diferido que no se pudo descargar. */
export class LimiteError extends Component<
  Props,
  { fallo: boolean; error?: unknown }
> {
  state: { fallo: boolean; error?: unknown } = { fallo: false }

  static getDerivedStateFromError(error: unknown) {
    return { fallo: true, error }
  }

  render() {
    const { alternativa, children } = this.props
    if (!this.state.fallo) return children
    return typeof alternativa === "function"
      ? alternativa(this.state.error)
      : alternativa
  }
}
