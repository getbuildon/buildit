"use client"

import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { buscarEmpresasParecidas } from "@/app/backoffice/empresas/actions"
import { Button } from "@/library/atoms/button/Button"
import { Notice } from "@/library/molecules/notice/Notice"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { fichaHref } from "@/lib/backoffice/navigation"

type Props = {
  nombre: string
  /** La empresa que se está editando: no se compara con ella misma. */
  excluir?: string
  /** Elegir la existente en lugar de crear otra. Sin esto, se abre su ficha en otra pestaña. */
  onElegir?: (empresa: { id: string; name: string }) => void
}

/** Avisa si ya hay empresas con ese nombre o uno parecido. */
export function AvisoDeParecidas({ nombre, excluir, onElegir }: Props) {
  const [estable, setEstable] = useState(nombre.trim())
  useEffect(() => {
    const reloj = window.setTimeout(() => setEstable(nombre.trim()), 400)
    return () => window.clearTimeout(reloj)
  }, [nombre])
  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "parecidas", estable, excluir ?? null],
    queryFn: () => buscarEmpresasParecidas(estable, excluir),
    enabled: estable.length >= 2,
  })
  const parecidas = estable.length >= 2 ? (query.data ?? []) : []
  if (parecidas.length === 0) return null
  const hayIgual = parecidas.some((p) => p.igual)

  return (
    <Notice
      tone={hayIgual ? "danger" : "caution"}
      title={hayIgual ? "Ya existe una empresa con ese nombre" : "Hay empresas con un nombre parecido"}
    >
      <ul className="flex flex-col gap-related">
        {parecidas.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-compact">
            <span>{p.name}</span>
            {onElegir ? (
              <Button variant="ghost" size="compact" onClick={() => onElegir({ id: p.id, name: p.name })}>
                Usar esta
              </Button>
            ) : (
              <a href={fichaHref("empresas", p.id)} target="_blank" rel="noreferrer" className="focus-ring rounded-box underline">
                Ver ficha
              </a>
            )}
          </li>
        ))}
      </ul>
    </Notice>
  )
}
