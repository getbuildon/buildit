import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { TitleField } from "./TitleField"

function Ejemplo({ inicial, error, size }: { inicial: string; error?: string; size?: "heading" | "label" }) {
  const [valor, setValor] = useState(inicial)
  return <TitleField size={size} label="Título de la novedad" placeholder="Título de la novedad" value={valor} onValueChange={setValor} error={valor ? undefined : error} required />
}

const rules = [
  { title: "Un solo lugar", body: "El título es el campo: no se repite más abajo en el formulario." },
  { title: "Se nota que se edita", body: "El lápiz está siempre, también en el celular." },
  { title: "Vacío, dice qué va", body: "Muestra el texto de ayuda en vez de un título inventado." },
] as const

function TitleFieldDoc() {
  return (
    <FoundationDoc kicker="Moléculas" title="TitleField" lede="El título de lo que se edita, que se cambia ahí mismo.">
      <DocSection title="Ejemplos">
        <div className="flex max-w-reading min-w-0 flex-col gap-group">
          <Ejemplo inicial="Arrancó la obra" />
          <Ejemplo inicial="Terminamos la losa del piso 4 y ya empezamos con la mampostería del piso 5" />
          <div className="flex items-center gap-snug border-b border-line pb-snug">
            <Ejemplo inicial="Inicio de Obra" />
            <span className="shrink-0 text-meta text-ink-muted">1 de 3</span>
          </div>
          <Ejemplo inicial="Obra gruesa" size="label" />
          <Ejemplo inicial="" error="El título es obligatorio." />
        </div>
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Moléculas/TitleField" } satisfies Meta

export default meta

export const Ejemplos: StoryObj = { render: () => <TitleFieldDoc /> }
