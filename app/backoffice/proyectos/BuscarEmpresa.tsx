"use client"

import { useEffect, useState } from "react"
import { Search, X } from "lucide-react"

import { searchBackofficeProjectCompanyCandidates } from "@/app/backoffice/proyectos/actions"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Field } from "@/library/molecules/field/Field"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"

export type EmpresaElegida = { id: string; name: string }

type Props = { valor: EmpresaElegida | null; onElegir: (empresa: EmpresaElegida | null) => void; error?: string }

/** Elegir la empresa de una obra (busca en el servidor, desde 2 letras). */
export function BuscarEmpresa({ valor, onElegir, error }: Props) {
  const [texto, setTexto] = useState("")
  const [resultado, setResultado] = useState<{ de: string; empresas: EmpresaElegida[]; fallo: boolean } | null>(null)
  const termino = texto.trim()

  useEffect(() => {
    if (valor || termino.length < 2) return
    let vigente = true
    const reloj = window.setTimeout(() => {
      searchBackofficeProjectCompanyCandidates(termino).then(
        (empresas) => vigente && setResultado({ de: termino, empresas, fallo: false }),
        () => vigente && setResultado({ de: termino, empresas: [], fallo: true }),
      )
    }, 300)
    return () => {
      vigente = false
      window.clearTimeout(reloj)
    }
  }, [termino, valor])

  if (valor) {
    return (
      <div className="flex flex-col gap-compact">
        <p className="text-label">
          Empresa <span className="text-fn-danger" aria-hidden>*</span>
        </p>
        <div className="flex items-center justify-between gap-snug rounded-control border border-line py-related pr-related pl-snug">
          <span className="min-w-0 truncate text-body">{valor.name}</span>
          <IconButton
            icon={X}
            label="Cambiar empresa"
            size="compact"
            onClick={() => {
              setTexto("")
              onElegir(null)
            }}
          />
        </div>
      </div>
    )
  }
  const listo = resultado?.de === termino ? resultado : null
  return (
    <div className="flex flex-col gap-compact">
      <Field label="Empresa" required error={error}>
        <InputGroup
          type="search"
          placeholder="Buscar empresa"
          start={<Search />}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onClear={() => setTexto("")}
        />
      </Field>
      {termino.length >= 2 ? (
        <div aria-live="polite">
          {!listo ? (
            <p className="text-meta text-ink-muted">Buscando…</p>
          ) : listo.fallo ? (
            <p className="text-meta text-fn-danger">No pudimos buscar. Probá de nuevo.</p>
          ) : listo.empresas.length === 0 ? (
            <p className="text-meta text-ink-muted">No encontramos empresas con esa búsqueda.</p>
          ) : (
            <ul className="flex max-h-48 flex-col overflow-y-auto rounded-control border border-line bg-canvas-raised p-related">
              {listo.empresas.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => onElegir(e)}
                    className="focus-ring state-veil w-full cursor-pointer truncate rounded-compact px-compact py-compact text-left text-body"
                  >
                    {e.name}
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
