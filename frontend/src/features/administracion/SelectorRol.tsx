import { ETIQUETAS_ROL, ROLES, type Rol } from "@/auth/roles"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

interface Props {
  valor: Rol
  alCambiar: (rol: Rol) => void
}

export function SelectorRol({ valor, alCambiar }: Props) {
  return (
    <RadioGroup
      aria-label="Rol"
      value={valor}
      onValueChange={(rol) => alCambiar(rol as Rol)}
    >
      {ROLES.map((rol) => (
        <label key={rol} className="flex items-center gap-3 text-sm">
          <RadioGroupItem value={rol} />
          {ETIQUETAS_ROL[rol]}
        </label>
      ))}
    </RadioGroup>
  )
}
