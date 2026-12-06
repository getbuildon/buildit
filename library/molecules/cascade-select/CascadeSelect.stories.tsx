import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { DocExamples, DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { CascadeSelect, type CascadeSelectGroup } from "./CascadeSelect"

const roles: CascadeSelectGroup[] = [
  {
    id: "admin",
    label: "Admin",
    options: ["Administrador", "Gerente", "Project Manager"].map((r) => ({ value: `admin::${r}`, label: r })),
  },
  {
    id: "supervisor",
    label: "Supervisor",
    options: ["Director de obra", "Jefe de obra", "Capataz"].map((r) => ({ value: `supervisor::${r}`, label: r })),
  },
  {
    id: "operator",
    label: "Operador",
    options: ["Oficial", "Medio oficial", "Ayudante"].map((r) => ({ value: `operator::${r}`, label: r })),
  },
]

const rules = [
  { title: "Cuando la opción depende de un grupo", body: "Tipo de usuario → rol. Si alcanza con ver todo junto, Select con grupos." },
  { title: "Se ve el grupo elegido", body: "El campo muestra la opción y, en gris, su grupo: «Capataz · Supervisor»." },
  { title: "Teclado", body: "Enter abre, flechas arriba y abajo recorren, a la derecha entra al grupo y a la izquierda vuelve." },
] as const

function ConValor() {
  const [value, setValue] = useState("supervisor::Capataz")
  return <CascadeSelect aria-label="Rol" groups={roles} value={value} onValueChange={setValue} className="w-72" />
}

function CascadeSelectDoc() {
  return (
    <FoundationDoc kicker="Moléculas" title="CascadeSelect" lede="Elegir en dos niveles: primero el grupo, después la opción. Mismo aspecto que Select.">
      <DocSection title="Variantes">
        <DocExamples
          items={[
            { name: "Vacío", node: <CascadeSelect aria-label="Rol" groups={roles} placeholder="Elegí un rol" className="w-72" /> },
            { name: "Con valor", node: <ConValor /> },
            {
              name: "Error · deshabilitado",
              node: (
                <>
                  <CascadeSelect aria-label="Rol" groups={roles} placeholder="Elegí un rol" invalid className="w-48" />
                  <CascadeSelect aria-label="Rol" groups={roles} value="admin::Gerente" disabled className="w-48" />
                </>
              ),
            },
          ]}
        />
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Moléculas/CascadeSelect" } satisfies Meta

export default meta

export const Variantes: StoryObj = { render: () => <CascadeSelectDoc /> }
