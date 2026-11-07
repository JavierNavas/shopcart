import { Component, type ReactNode } from "react"

interface Props {
  alternativa: ReactNode
  children: ReactNode
}

/** Contiene el fallo de una parte de la pantalla, como un bloque diferido que no se pudo descargar. */
export class LimiteError extends Component<Props, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    return this.state.fallo ? this.props.alternativa : this.props.children
  }
}
