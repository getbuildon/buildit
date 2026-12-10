"use client"

/* Incidencia de un rubro: cuánto pesa en el avance de la obra. Sin fijar, se reparte sola
   entre los rubros; fijada, queda en el valor que se escribe. Se guarda en el borrador
   mientras se escribe (si se borra todo y se sale, vuelve a repartirse sola). */

import { useRef, useState } from "react"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { formatPercent } from "@/library/foundations/format/format"
import { cn } from "@/library/lib/cn"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import type { RubroItemDraft } from "@/lib/projects/createProjectDraft"
import {
  finalizeManualRubroWeightPercent,
  getRubroEffectiveWeightValue,
  isRubroWeightAuto,
} from "@/lib/projects/rubroWeights"

/** Deja solo números y un decimal; si pasa de 100, queda en 100. */
function limpiarPorcentaje(texto: string): string {
  const normalizado = texto.replace(",", ".")
  if (normalizado === "") return ""
  const limpio = normalizado.replace(/[^\d.]/g, "")
  const [entero, ...resto] = limpio.split(".")
  const digitos = resto.length === 0 ? entero : `${entero}.${resto.join("").slice(0, 1)}`
  const numero = Number.parseFloat(digitos)
  if (Number.isFinite(numero) && numero > 100) return "100"
  return digitos
}

type Props = {
  rubro: RubroItemDraft
  nombre: string
  /** Todos los rubros: para saber cuánto le toca si se reparte solo. */
  rubros: RubroItemDraft[]
  /** «» = se reparte solo; un número = fijada en ese valor. */
  onChange: (weightPercent: string) => void
  conError?: boolean
  /** En la lista del reparto: sin la explicación de abajo. */
  compacta?: boolean
}

export function IncidenciaDelRubro({ rubro, nombre, rubros, onChange, conError = false, compacta = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  // Fijada pero con el campo vacío mientras se escribe: el borrador la ve «sola» hasta que haya un número.
  const [fijandoVacia, setFijandoVacia] = useState(false)
  const fija = !isRubroWeightAuto(rubro) || fijandoVacia

  const fijar = (siguiente: boolean) => {
    if (siguiente) {
      onChange(getRubroEffectiveWeightValue(rubro, rubros))
      setFijandoVacia(true)
      requestAnimationFrame(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      })
    } else {
      setFijandoVacia(false)
      onChange("")
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-x-group gap-y-related", compacta && "justify-end")}>
      {fija ? (
        <InputGroup
          ref={inputRef}
          size="compact"
          end="%"
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Incidencia fija de ${nombre}`}
          invalid={conError}
          value={rubro.weightPercent}
          onChange={(event) => {
            setFijandoVacia(true)
            onChange(limpiarPorcentaje(event.target.value))
          }}
          onBlur={() => {
            setFijandoVacia(false)
            // Vacía al salir: vuelve a repartirse sola.
            if (!rubro.weightPercent.trim()) return
            const final = finalizeManualRubroWeightPercent(rubro.weightPercent)
            if (final !== rubro.weightPercent) onChange(final)
          }}
          groupClassName="w-24"
          className="text-right tabular-nums"
        />
      ) : (
        // En la lista, mismo alto y ancho que el campo: la fila no cambia al fijarla.
        <span
          className={cn(
            "tabular-nums",
            compacta
              ? "flex h-control-compact w-24 items-center justify-end px-snug text-body text-ink-muted"
              : "text-title",
          )}
        >
          {formatPercent(Number(getRubroEffectiveWeightValue(rubro, rubros)), 1)}
          <span className="sr-only"> (se reparte solo)</span>
        </span>
      )}
      <label className="inline-flex cursor-pointer items-center gap-compact">
        <Checkbox checked={fija} onCheckedChange={(valor) => fijar(valor === true)} />
        <span className="text-meta">
          Fija
          <span className="sr-only"> la incidencia de {nombre}</span>
        </span>
      </label>
      {compacta ? null : (
        <p className="basis-full text-meta text-ink-muted">
          {fija
            ? "Queda en este valor. El resto se reparte entre los rubros sin fijar."
            : "Se reparte sola entre los rubros sin fijar. Tildá «Fija» para poner un valor propio."}
        </p>
      )}
    </div>
  )
}
