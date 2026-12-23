import type { Meta, StoryObj } from "@storybook/react-vite"
import { ListFilter, MapPin, Plus, Search } from "lucide-react"
import { useState } from "react"
import { FloatingButton, floatingButtonSpace } from "../../atoms/button/FloatingButton"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { cn } from "../../lib/cn"
import { Combobox } from "../../molecules/combobox/Combobox"
import { DateRangePicker, type DateRange } from "../../molecules/date-picker/DateRangePicker"
import { InputGroup } from "../../molecules/input-group/InputGroup"
import { Select, SelectItem } from "../../molecules/select/Select"
import { PageHeader } from "../page-header/PageHeader"
import { FilterBar } from "./FilterBar"

const rules = [
  { title: "Buscar, siempre a la vista", body: "En el celular el buscador queda en la pantalla; el resto, en el panel «Filtros»." },
  { title: "Lo puesto se nota", body: "El número al lado de «Filtros» y el renglón de abajo dicen qué se está viendo." },
  { title: "Una acción flotante", body: "FloatingButton es para la acción principal de una lista. Una por pantalla." },
] as const

const LUGARES = Array.from({ length: 40 }, (_, i) => ({ value: String(i), label: `Local ${i + 1}`, group: `Piso ${Math.floor(i / 8) + 1}` }))

function Pantalla() {
  const [periodo, setPeriodo] = useState<DateRange | undefined>({ from: new Date(2026, 11, 1), to: new Date(2026, 11, 31) })
  const [estado, setEstado] = useState("todos")
  const [lugar, setLugar] = useState<string | undefined>()
  const [busqueda, setBusqueda] = useState("")
  const puestos = [periodo, estado !== "todos", lugar].filter(Boolean).length
  return (
    <div className={cn("flex flex-col gap-group", floatingButtonSpace)}>
      <PageHeader
        title="Trabajo Diario"
        actions={
          <FloatingButton>
            <Plus className="size-icon-sm" aria-hidden /> Cargar avance
          </FloatingButton>
        }
      />
      <FilterBar
        filters={[
          { label: "Período", control: <DateRangePicker value={periodo} onChange={setPeriodo} aria-label="Período" className="w-full" /> },
          {
            label: "Estado",
            control: (
              <Select value={estado} onValueChange={setEstado} aria-label="Estado" icon={ListFilter} className="w-full">
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="proceso">En proceso</SelectItem>
              </Select>
            ),
          },
          {
            label: "Ubicación",
            control: (
              <Combobox
                options={LUGARES}
                value={lugar}
                onValueChange={setLugar}
                placeholder="Toda la obra"
                aria-label="Ubicación"
                icon={MapPin}
                className="w-full"
              />
            ),
          },
        ]}
        search={
          <InputGroup
            type="search"
            aria-label="Buscar"
            placeholder="Buscar tarea"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onClear={() => setBusqueda("")}
            start={<Search />}
          />
        }
        active={puestos}
        onClear={() => {
          setPeriodo(undefined)
          setEstado("todos")
          setLugar(undefined)
        }}
        resultLabel="Ver 24 trabajos"
        summary="1 dic 2026 – 31 dic 2026 · 24 trabajos"
      />
      <ul className="divide-y divide-line rounded-surface border border-line bg-canvas-raised">
        {Array.from({ length: 24 }, (_, i) => (
          <li key={i} className="p-group text-body">
            Levantar muros {i + 1}
          </li>
        ))}
      </ul>
    </div>
  )
}

const meta = { title: "Organismos/FilterBar" } satisfies Meta

export default meta

export const Pagina: StoryObj = {
  render: () => (
    <div className="p-group">
      <Pantalla />
    </div>
  ),
  parameters: { layout: "fullscreen" },
}

export const Reglas: StoryObj = {
  render: () => (
    <FoundationDoc kicker="Organismos" title="FilterBar" lede="Los filtros de una lista, y la acción principal flotante en el celular.">
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  ),
}
