import type { Meta, StoryObj } from "@storybook/react-vite"
import { BadgeCheck, Flag, HardHat, Users } from "lucide-react"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs"
import { Card } from "../card/Card"
import { LinkList } from "../link-list/LinkList"
import { LinkCard } from "./LinkCard"

const reglas = [
  { title: "De lo general a lo particular", body: "Portada con LinkCard por sección; adentro, LinkList; en cada página, Breadcrumbs para volver un nivel." },
  { title: "Toda la card es el link", body: "LinkCard con asChild sobre el Link del framework. Nada tocable adentro." },
  { title: "Piezas nuevas, no variantes de Card", body: "Card sigue igual en la app; estas se suman sin tocar lo que ya se ve." },
] as const

function NavegacionDoc() {
  return (
    <FoundationDoc kicker="Moléculas" title="Navegación" lede="Para ir de una portada a sus secciones: tarjetas de destino, listas con flecha y migas. Nacieron con el centro de ayuda.">
      <DocSection title="LinkCard">
        <div className="grid gap-snug sm:grid-cols-2">
          <LinkCard href="#" icon={Flag} title="Primeros pasos" description="Crear la obra y dejarla lista para trabajar." meta="2 guías" />
          <LinkCard href="#" icon={HardHat} title="En obra" description="Cargar el trabajo del día y seguir el avance." meta="5 guías" />
          <LinkCard href="#" icon={BadgeCheck} title="Certificaciones" description="Revisar y aprobar lo que cargó el equipo." meta="1 guía" />
          <LinkCard href="#" icon={Users} title="Equipo y permisos" description="Quién entra a la obra y qué puede hacer." meta="2 guías" />
        </div>
      </DocSection>
      <DocSection title="LinkCard compact" lede="Para espacios angostos, como el panel de ayuda: de a dos por fila.">
        <div className="grid max-w-80 grid-cols-2 gap-snug">
          <LinkCard href="#" size="compact" icon={Flag} title="Primeros pasos" meta="2 guías" />
          <LinkCard href="#" size="compact" icon={HardHat} title="En obra" meta="5 guías" />
          <LinkCard href="#" size="compact" icon={BadgeCheck} title="Certificaciones" meta="1 guía" />
          <LinkCard href="#" size="compact" icon={Users} title="Equipo" meta="2 guías" />
        </div>
      </DocSection>
      <DocSection title="LinkList">
        <Card className="max-w-reading p-snug">
          <LinkList
            items={[
              { id: "1", href: "#", title: "Cómo cargar el avance del día", description: "Registrar qué se hizo, con comentarios y fotos." },
              { id: "2", href: "#", title: "Trabajar sin señal", description: "Qué se guarda en tu dispositivo y cuándo se envía." },
              { id: "3", href: "#", title: "Cómo certificar tareas" },
            ]}
          />
        </Card>
        <div className="max-w-64">
          <LinkList
            density="compact"
            items={[
              { id: "1", href: "#", title: "Cargar el avance" },
              { id: "2", href: "#", title: "Trabajar sin señal", current: true },
              { id: "3", href: "#", title: "Cómo se calcula el avance" },
            ]}
          />
        </div>
      </DocSection>
      <DocSection title="Breadcrumbs">
        <Breadcrumbs items={[{ label: "Centro de ayuda", href: "#" }, { label: "En obra", href: "#" }, { label: "Trabajar sin señal" }]} />
      </DocSection>
      <DocRules rules={reglas} />
    </FoundationDoc>
  )
}

const meta = { title: "Moléculas/Navegación" } satisfies Meta

export default meta

export const Navegacion: StoryObj = { name: "Navegación", render: () => <NavegacionDoc /> }
