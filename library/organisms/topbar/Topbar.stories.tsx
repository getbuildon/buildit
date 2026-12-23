import type { Meta, StoryObj } from "@storybook/react-vite"
import { ChevronsUpDown, CircleHelp } from "lucide-react"
import { Avatar } from "../../atoms/avatar/Avatar"
import { IconButton } from "../../atoms/button/IconButton"
import { MenuButton } from "../../atoms/button/MenuButton"
import { Icon } from "../../atoms/icon/Icon"
import { LogoMark } from "../../atoms/logo-mark/LogoMark"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { Topbar } from "./Topbar"

const rules = [
  { title: "La misma obra que en el menú", body: "Logo, nombre y empresa, como arriba del menú lateral. Tocarla permite cambiar de obra." },
  { title: "A la derecha, lo personal", body: "Ayuda y la persona. Si están en la barra, no se repiten dentro del menú." },
  { title: "Sin la sección", body: "Dónde se está lo dice el título de la pantalla, justo abajo." },
] as const

function Barra({ obra, empresa }: { obra: string; empresa: string }) {
  return (
    <div className="w-full max-w-97.5 overflow-hidden rounded-surface border border-line">
      <Topbar
        start={<MenuButton />}
        place={
          <button type="button" className="focus-ring state-veil flex max-w-full min-w-0 cursor-pointer items-center gap-snug rounded-control p-related pr-compact text-left">
            <LogoMark size="sm" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-label">{obra}</span>
              <span className="truncate text-meta text-ink-muted">{empresa}</span>
            </span>
            <Icon icon={ChevronsUpDown} size="xs" className="shrink-0 text-ink-muted" />
          </button>
        }
        end={
          <>
            <IconButton icon={CircleHelp} label="Ayuda" tooltip={false} className="[&_svg]:size-icon-md" />
            <button type="button" aria-label="Menú de Ana Pérez" className="focus-ring state-veil -mr-[6px] flex size-control shrink-0 cursor-pointer items-center justify-center rounded-pill">
              <Avatar name="Ana Pérez" size="sm" tone="naranja" />
            </button>
          </>
        }
      />
    </div>
  )
}

const meta = { title: "Organismos/Topbar" } satisfies Meta

export default meta

export const Ejemplos: StoryObj = {
  render: () => (
    <FoundationDoc kicker="Organismos" title="Topbar" lede="La barra de arriba en el celular: el menú y la obra.">
      <DocSection title="La obra y su empresa" lede="Tocar la obra permite cambiar a otra.">
        <div className="flex flex-col gap-group">
          <Barra obra="Edificio 123a" empresa="Empresa 123" />
          <Barra obra="Complejo residencial Altos de la Costanera Norte" empresa="Desarrollos del Litoral" />
        </div>
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  ),
}
