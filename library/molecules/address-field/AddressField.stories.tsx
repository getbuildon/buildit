import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { DocExamples, DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { Field } from "../field/Field"
import { AddressField, type AddressSuggestion } from "./AddressField"

const direcciones: AddressSuggestion[] = [
  { id: "1", main: "Av. del Libertador 1234", secondary: "Vicente López, Buenos Aires" },
  { id: "2", main: "Av. del Libertador 1234", secondary: "CABA" },
  { id: "3", main: "Libertad 1234", secondary: "Rosario, Santa Fe" },
  { id: "4", main: "Barrio Los Lagos, lote 112", secondary: "Nordelta, Tigre, Buenos Aires" },
]

/** Simula el servicio: tarda un poco y filtra. */
const buscar = (texto: string, signal: AbortSignal) =>
  new Promise<AddressSuggestion[]>((resolver, rechazar) => {
    const reloj = setTimeout(() => {
      const t = texto.toLowerCase()
      resolver(direcciones.filter((d) => `${d.main} ${d.secondary}`.toLowerCase().includes(t)))
    }, 300)
    signal.addEventListener("abort", () => {
      clearTimeout(reloj)
      rechazar(new DOMException("cortado", "AbortError"))
    })
  })

function Ejemplo() {
  const [valor, setValor] = useState("")
  const [elegida, setElegida] = useState<AddressSuggestion | null>(null)
  return (
    <Field label="Dirección" required description={elegida ? `Elegida: ${elegida.main}, ${elegida.secondary}` : "Probá «liber» o «lagos»."} className="w-96">
      <AddressField
        value={valor}
        onValueChange={(t) => {
          setValor(t)
          setElegida(null)
        }}
        search={buscar}
        onPick={(s) => {
          setValor([s.main, s.secondary].filter(Boolean).join(", "))
          setElegida(s)
        }}
        placeholder="Calle y número, localidad"
        footer="Sugerencias de ejemplo"
      />
    </Field>
  )
}

const rules = [
  { title: "Se puede escribir libre", body: "Sin señal o sin resultados, se guarda lo escrito. Elegir una sugerencia suma la ubicación exacta." },
  { title: "No sabe del proveedor", body: "Recibe `search` y `onPick`: la app decide de dónde salen las sugerencias (pasan por el servidor de datos)." },
  { title: "Teclado", body: "Flechas para moverse, Enter para elegir, Escape para cerrar. El foco no sale del campo." },
] as const

function Doc() {
  return (
    <FoundationDoc kicker="Moléculas" title="AddressField" lede="Una dirección con sugerencias mientras se escribe.">
      <DocSection title="Ejemplos">
        <DocExamples items={[{ name: "Con sugerencias", node: <Ejemplo /> }]} />
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Moléculas/AddressField" } satisfies Meta

export default meta

export const Ejemplos: StoryObj = { render: () => <Doc /> }
