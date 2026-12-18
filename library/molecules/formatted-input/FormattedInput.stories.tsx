import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { DocExamples, DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import type { FormatoDeCampo } from "../../lib/formatos"
import { Field } from "../field/Field"
import { FormattedInput } from "./FormattedInput"

function Probar({ format, label, end, decimals }: { format: FormatoDeCampo; label: string; end?: string; decimals?: number }) {
  const [value, setValue] = useState("")
  return (
    <Field label={label} description={value ? `Se guarda: «${value}»` : "Escribí y salí del campo."}>
      <FormattedInput format={format} value={value} onValueChange={setValue} end={end} decimals={decimals} />
    </Field>
  )
}

const rules = [
  { title: "El formato va al salir del campo", body: "Mientras se escribe solo se sacan los caracteres que nunca pueden ir (letras en un teléfono). Guiones, miles y minúsculas se ponen al salir, así el cursor no salta." },
  { title: "Lo que no se lee, queda como está", body: "Si el texto no es un número o un CUIT completo, no se toca: la regla del formulario marca el error con su mensaje." },
  { title: "El teclado justo", body: "Correo y teléfono usan el teclado y el autocompletar del celular; CUIT, números y porcentajes, el teclado numérico." },
  { title: "Números como se escriben acá", body: "«2.500» son dos mil quinientos y «2,5» dos y medio; también se acepta «2.5». Al salir queda «2.500,5»." },
  { title: "El mensaje dice qué hacer", body: "«Escribí un teléfono válido, por ejemplo +54 11 1234 5678.», «El CUIT no es válido. Revisá los 11 números.»" },
] as const

function FormattedInputDoc() {
  return (
    <FoundationDoc
      kicker="Moléculas"
      title="FormattedInput"
      lede="Campos de correo, teléfono, CUIT, números y porcentajes: filtra al escribir y ordena el texto al salir."
    >
      <DocSection title="Formatos">
        <DocExamples
          items={[
            { name: "Correo", node: <FormattedInput format="email" value="ana@obra.com.ar" onValueChange={() => {}} /> },
            { name: "Teléfono", node: <FormattedInput format="phone" value="+54 11 1234-5678" onValueChange={() => {}} /> },
            { name: "CUIT", node: <FormattedInput format="cuit" value="30-71234567-8" onValueChange={() => {}} /> },
            { name: "Importe", node: <FormattedInput format="number" value="2.500,50" start="USD" onValueChange={() => {}} /> },
            { name: "Superficie", node: <FormattedInput format="number" value="1.250" end="m²" onValueChange={() => {}} /> },
            { name: "Porcentaje", node: <FormattedInput format="percent" value="12,5" onValueChange={() => {}} /> },
            {
              name: "Con error",
              node: (
                <Field label="CUIT" error="El CUIT no es válido. Revisá los 11 números.">
                  <FormattedInput format="cuit" value="30-71234567-9" invalid onValueChange={() => {}} />
                </Field>
              ),
            },
          ]}
        />
      </DocSection>
      <DocSection title="Probalo" lede="Probá «30712345678», «  +54   11 1234 5678 », «Ana@Obra.COM» o «2500,5».">
        <div className="flex max-w-dialog flex-col gap-group">
          <Probar format="email" label="Correo electrónico" />
          <Probar format="phone" label="Teléfono" />
          <Probar format="cuit" label="CUIT" />
          <Probar format="number" label="Monto (USD)" />
          <Probar format="percent" label="Incidencia" decimals={1} />
        </div>
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Moléculas/FormattedInput" } satisfies Meta

export default meta

export const Estados: StoryObj = { render: () => <FormattedInputDoc /> }
