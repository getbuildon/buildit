"use client"

import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react"
import { useSyncExternalStore } from "react"

import { Icon } from "@/library/atoms/icon/Icon"
import { MenuItem, MenuLabel } from "@/library/molecules/menu/Menu"
import { Segmented } from "@/library/molecules/segmented/Segmented"

import { elegirTema, escucharTema, temaGuardado, type Tema } from "@/lib/tema"

/** Modo claro, oscuro o el del dispositivo: las piezas que comparten el inicio y la obra. */

export const OPCIONES_DE_TEMA: { tema: Tema; nombre: string; corto: string; icono: LucideIcon }[] = [
  { tema: "claro", nombre: "Claro", corto: "Claro", icono: Sun },
  { tema: "oscuro", nombre: "Oscuro", corto: "Oscuro", icono: Moon },
  { tema: "sistema", nombre: "Como el dispositivo", corto: "Dispositivo", icono: Monitor },
]

export function useTemaElegido(): Tema {
  return useSyncExternalStore(escucharTema, temaGuardado, () => "claro" as Tema)
}

/** Las tres opciones para poner dentro de un Menu. `mantenerAbierto`: elegir no cierra el menú. */
export function OpcionesDeTema({ mantenerAbierto = false }: { mantenerAbierto?: boolean }) {
  const tema = useTemaElegido()
  return (
    <>
      <MenuLabel>Modo de color</MenuLabel>
      {OPCIONES_DE_TEMA.map((opcion) => (
        <MenuItem
          key={opcion.tema}
          icon={opcion.icono}
          role="menuitemradio"
          aria-checked={opcion.tema === tema}
          onSelect={(event) => {
            if (mantenerAbierto) event.preventDefault()
            elegirTema(opcion.tema)
          }}
        >
          <span className="flex-1">{opcion.nombre}</span>
          {opcion.tema === tema ? <Icon icon={Check} size="xs" className="text-action-text" /> : null}
        </MenuItem>
      ))}
    </>
  )
}

/** Las tres opciones a la vista, para el menú del celular. */
export function SegmentadoDeTema() {
  const tema = useTemaElegido()
  return (
    <Segmented
      label="Modo de color"
      value={tema}
      onValueChange={(valor) => elegirTema(valor as Tema)}
      options={OPCIONES_DE_TEMA.map((opcion) => ({
        value: opcion.tema,
        label: (
          <span className="flex items-center gap-related">
            <Icon icon={opcion.icono} size="xs" /> {opcion.corto}
          </span>
        ),
      }))}
      className="flex w-full [&>button]:flex-auto [&>button]:px-related"
    />
  )
}
