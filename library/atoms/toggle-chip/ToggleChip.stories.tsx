import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { ToggleChip } from "./ToggleChip"

const unidades = [
  { id: "13", meta: "2 de 3" },
  { id: "14", meta: "1 de 3" },
  { id: "15", meta: "0 de 3" },
]

function Unidades() {
  const [elegidas, setElegidas] = useState<string[]>(["13", "14"])
  return (
    <div role="group" aria-label="Unidades" className="flex flex-wrap gap-compact">
      {unidades.map((u) => (
        <ToggleChip
          key={u.id}
          pressed={elegidas.includes(u.id)}
          onPressedChange={(si) => setElegidas((actual) => (si ? [...actual, u.id] : actual.filter((id) => id !== u.id)))}
          meta={u.meta}
        >
          {u.id}
        </ToggleChip>
      ))}
      <ToggleChip pressed={false} onPressedChange={() => {}} disabled meta="ya completada">
        16
      </ToggleChip>
    </div>
  )
}

const rules = [
  { title: "Pocas opciones, nombre corto", body: "Unidades, días, turnos. Con más de una docena conviene una lista con Checkbox." },
  { title: "Varias a la vez", body: "Si solo se puede elegir una, va Segmented." },
  { title: "No solo color", body: "Elegida lleva tilde; sin elegir, un más. El lector de pantalla dice «presionado»." },
  { title: "Fácil de tocar", body: "44 px de alto en el celular y 36 en pantallas más grandes." },
] as const

function ToggleChipDoc() {
  return (
    <FoundationDoc kicker="Átomos" title="ToggleChip" lede="Un botón que queda elegido. Tocá las unidades.">
      <DocSection title="Unidades con dato">
        <Unidades />
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Átomos/ToggleChip" } satisfies Meta

export default meta

export const Ejemplos: StoryObj = { render: () => <ToggleChipDoc /> }
