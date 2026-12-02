"use client"

import { useState } from "react"

import { reenviarInvitacionDeObra } from "@/app/backoffice/altas"
import type { InvitacionPendiente } from "@/app/backoffice/fichas"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { useToast } from "@/components/ui/toast"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

/** Invitaciones a obras que nadie aceptó todavía, para volver a mandarlas. */
export function InvitacionesPendientes({ invitaciones, mostrar }: { invitaciones: InvitacionPendiente[]; mostrar: "persona" | "obra" }) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [enviando, setEnviando] = useState<string | null>(null)
  if (invitaciones.length === 0) return null

  const reenviar = async (i: InvitacionPendiente) => {
    setEnviando(i.id)
    const resultado = await reenviarInvitacionDeObra(i.id).catch(() => ({ ok: false as const, error: "No pudimos reenviar la invitación. Probá de nuevo." }))
    setEnviando(null)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success(`Reenviamos la invitación a ${i.email}.`)
    void invalidar()
  }

  return (
    <section aria-label="Invitaciones pendientes" className="flex flex-col gap-snug">
      <h2 className="text-heading">
        Invitaciones pendientes <span className="text-ink-muted">{invitaciones.length}</span>
      </h2>
      <ul className="flex flex-col divide-y divide-line rounded-surface border border-line bg-canvas-raised">
        {invitaciones.map((i) => {
          const vencida = i.venceEl !== null && new Date(i.venceEl) < new Date()
          return (
            <li key={i.id} className="flex flex-wrap items-center gap-snug px-group py-snug">
              <span className="flex min-w-0 flex-1 flex-col">
                {mostrar === "obra" && i.obra ? (
                  <LinkAFicha tipo="proyectos" id={i.obra.id}>
                    {i.obra.nombre}
                  </LinkAFicha>
                ) : (
                  <span className="text-label">{i.nombre}</span>
                )}
                <span className="text-meta break-words text-ink-muted">
                  {[mostrar === "persona" ? i.email : null, i.detalle, i.venceEl && !vencida ? `vence el ${formatArgentinaTableDate(i.venceEl)}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {vencida ? (
                <Badge tone="caution" size="compact">
                  Vencida
                </Badge>
              ) : null}
              <Button
                variant="outline"
                size="compact"
                loading={enviando === i.id}
                loadingLabel="Enviando"
                disabled={enviando !== null}
                onClick={() => void reenviar(i)}
              >
                Reenviar
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
