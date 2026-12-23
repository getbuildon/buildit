import { MapPin } from "lucide-react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { Button } from "../../atoms/button/Button"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { ContextHeader } from "./ContextHeader"

const cambiar = (
  <Button variant="outline" size="compact">
    Cambiar
  </Button>
)

const rules = [
  { title: "Lo elegido antes", body: "Dónde se trabaja, para quién o de qué fecha: algo que vale para todo el paso." },
  { title: "Siempre en el mismo lugar", body: "Arriba del contenido, igual en cada paso que depende de eso." },
  { title: "Se puede cambiar", body: "Con un botón que lleva a donde se eligió." },
] as const

function ContextHeaderDoc() {
  return (
    <FoundationDoc kicker="Moléculas" title="ContextHeader" lede="Sobre qué se está trabajando, bien a la vista.">
      <DocSection title="Ejemplos">
        <div className="flex max-w-reading flex-col gap-group">
          <ContextHeader icon={MapPin} title="Piso 4" description="Locales 13, 14 y 15" action={cambiar} />
          <ContextHeader icon={MapPin} title="Planta baja" description="12 locales: 1, 2, 3 y 9 más" action={cambiar} />
          <ContextHeader icon={MapPin} title="Piso 4" description="Local 13" />
        </div>
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Moléculas/ContextHeader" } satisfies Meta

export default meta

export const Ejemplos: StoryObj = { render: () => <ContextHeaderDoc /> }
