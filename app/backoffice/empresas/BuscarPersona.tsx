"use client"

import { useEffect, useState } from "react"
import { Search } from "lucide-react"

import type { BackofficeOwnerCandidate } from "@/app/backoffice/empresas/actions"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"

type Props = {
  label: string
  buscar: (texto: string) => Promise<BackofficeOwnerCandidate[]>
  onElegir: (persona: BackofficeOwnerCandidate) => void
  disabled?: boolean
  autoFocus?: boolean
}

/** Buscar a alguien con cuenta por nombre o mail (busca en el servidor, desde 2 letras). */
export function BuscarPersona({ label, buscar, onElegir, disabled = false, autoFocus }: Props) {
  const [texto, setTexto] = useState("")
  const [resultado, setResultado] = useState<{ de: string; personas: BackofficeOwnerCandidate[]; fallo: boolean } | null>(null)
  const termino = texto.trim()

  useEffect(() => {
    if (termino.length < 2) return
    let vigente = true
    const reloj = window.setTimeout(() => {
      buscar(termino).then(
        (personas) => vigente && setResultado({ de: termino, personas, fallo: false }),
        () => vigente && setResultado({ de: termino, personas: [], fallo: true }),
      )
    }, 300)
    return () => {
      vigente = false
      window.clearTimeout(reloj)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al escribir
  }, [termino])

  const listo = resultado?.de === termino ? resultado : null
  return (
    <div className="flex flex-col gap-compact">
      <InputGroup
        type="search"
        aria-label={label}
        placeholder="Buscar por nombre o mail"
        autoFocus={autoFocus}
        start={<Search />}
        value={texto}
        disabled={disabled}
        onChange={(e) => setTexto(e.target.value)}
        // Enter acá busca: no manda el formulario que lo contiene.
        onKeyDown={(e) => (e.key === "Enter" ? e.preventDefault() : undefined)}
        onClear={() => setTexto("")}
      />
      {termino.length >= 2 ? (
        <div aria-live="polite">
          {!listo ? (
            <p className="text-meta text-ink-muted">Buscando…</p>
          ) : listo.fallo ? (
            <p className="text-meta text-fn-danger">No pudimos buscar. Probá de nuevo.</p>
          ) : listo.personas.length === 0 ? (
            <p className="text-meta text-ink-muted">No encontramos personas con esa búsqueda.</p>
          ) : (
            <ul className="flex max-h-48 flex-col overflow-y-auto rounded-control border border-line bg-canvas-raised p-related">
              {listo.personas.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onElegir(p)}
                    className="focus-ring state-veil flex w-full cursor-pointer flex-col rounded-compact px-compact py-related text-left disabled:opacity-(--state-disabled-opacity)"
                  >
                    <span className="truncate text-body">{p.name}</span>
                    <span className="truncate text-meta text-ink-muted">{p.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
