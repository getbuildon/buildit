"use client"

import { useState } from "react"
import { Button } from "@/library/atoms/button/Button"
import { Label } from "@/library/atoms/label/Label"
import { RadioGroup, RadioItem } from "@/library/atoms/radio/Radio"
import { Dialog, DialogContent } from "@/library/molecules"
import type { Choque, Lado } from "@/lib/combinarCambios"

/**
 * Cuando dos personas cambiaron lo mismo a la vez: una lista corta con cada choque y, para
 * cada uno, «lo tuyo» o «lo de la otra persona». Lo que no chocó ya se combinó solo.
 */
export function ChoquesDeCambios({
  choques,
  alConfirmar,
  alQuedarmeConLoUltimo,
  alCerrar,
}: {
  choques: Choque[]
  alConfirmar: (elecciones: Record<string, Lado>) => void
  /** Descartar todo lo propio y quedarse con lo que guardó la otra persona. */
  alQuedarmeConLoUltimo: () => void
  alCerrar: () => void
}) {
  const [elecciones, setElecciones] = useState<Record<string, Lado>>({})
  const abierto = choques.length > 0

  return (
    <Dialog open={abierto} onOpenChange={(open) => (open ? null : alCerrar())}>
      <DialogContent
        size="wide"
        title="Otra persona cambió lo mismo que vos"
        description={
          choques.length === 1
            ? "Mientras editabas, otra persona guardó un cambio en algo que también tocaste. El resto de sus cambios y los tuyos ya se sumaron. Elegí con cuál te quedás."
            : `Mientras editabas, otra persona guardó cambios en ${choques.length} cosas que también tocaste. El resto de sus cambios y los tuyos ya se sumaron. Elegí con cuál te quedás en cada una.`
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-snug">
            <Button variant="ghost" onClick={alQuedarmeConLoUltimo}>
              Descartar lo mío
            </Button>
            <div className="flex gap-snug">
              <Button variant="outline" onClick={alCerrar}>
                Cancelar
              </Button>
              <Button variant="action" onClick={() => alConfirmar(elecciones)}>
                Listo
              </Button>
            </div>
          </div>
        }
      >
        <ul className="flex max-h-[55vh] flex-col divide-y divide-line overflow-y-auto">
          {choques.map((choque, indice) => {
            const titulo = `choque-${indice}`
            const valor = elecciones[choque.clave] ?? "mio"
            const [mio, suyo] = opcionesDe(choque)
            return (
              <li key={choque.clave} className="flex flex-col gap-snug py-group first:pt-0 last:pb-0">
                <p id={titulo} className="text-label">
                  {[...choque.donde, choque.campo].filter(Boolean).join(" › ") || "Datos generales"}
                </p>
                <RadioGroup
                  aria-labelledby={titulo}
                  value={valor}
                  onValueChange={(v) => setElecciones((actuales) => ({ ...actuales, [choque.clave]: v as Lado }))}
                >
                  {(
                    [
                      ["mio", "Lo tuyo", mio],
                      ["suyo", "Lo de la otra persona", suyo],
                    ] as const
                  ).map(([lado, quien, texto]) => (
                    <div key={lado} className="flex items-start gap-compact">
                      <RadioItem id={`${titulo}-${lado}`} value={lado} className="mt-0.5" />
                      <Label htmlFor={`${titulo}-${lado}`} variant="option" className="flex flex-col">
                        <span className="text-meta text-ink-muted">{quien}</span>
                        <span className="break-words">{texto}</span>
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </li>
            )
          })}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function opcionesDe(choque: Choque): [string, string] {
  if (choque.tipo === "lo-borraste") return ["Borrarlo", "Dejarlo, con lo que cambió la otra persona"]
  if (choque.tipo === "lo-borro") return ["Dejarlo, con tus cambios", "Borrarlo (la otra persona lo borró)"]
  return [mostrar(choque.mio), mostrar(choque.suyo)]
}

function mostrar(valor: unknown): string {
  if (valor === undefined || valor === null || valor === "") return "(vacío)"
  if (typeof valor === "boolean") return valor ? "Sí" : "No"
  if (valor instanceof Blob) return "Una imagen nueva"
  if (typeof valor === "object") {
    const nombre = (valor as Record<string, unknown>).name ?? (valor as Record<string, unknown>).title
    return typeof nombre === "string" && nombre ? nombre : "Otra versión"
  }
  return String(valor)
}
