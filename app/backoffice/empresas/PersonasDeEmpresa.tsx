"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { UserPlus, X } from "lucide-react"

import {
  addBackofficeCompanyMember,
  getBackofficeCompanyMembers,
  removeBackofficeCompanyMember,
  searchBackofficeMemberCandidates,
  type BackofficeCompanyMember,
  type BackofficeCompanyRole,
  type BackofficeCompanyRow,
  type BackofficeOwnerCandidate,
} from "@/app/backoffice/empresas/actions"
import { BuscarPersona } from "@/app/backoffice/empresas/BuscarPersona"
import { VincularUsuario } from "@/app/backoffice/usuarios/VincularUsuario"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Notice } from "@/library/molecules/notice/Notice"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { entraATodas } from "@/lib/backoffice/vinculos"
import { COMPANY_ROLES, formatCompanyRole } from "@/lib/company/formatCompanyRole"

/** Las personas de una empresa por rol: ver su ficha, sumar y quitar. */
export function PersonasDeEmpresa({ empresa }: { empresa: BackofficeCompanyRow }) {
  const invalidar = useInvalidateBackoffice()
  const [sumando, setSumando] = useState<BackofficeCompanyRole | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState("")
  const [quitar, setQuitar] = useState<BackofficeCompanyMember | null>(null)
  const [vincular, setVincular] = useState<{ persona: BackofficeOwnerCandidate; rol: BackofficeCompanyRole } | null>(null)
  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "miembros", empresa.id],
    queryFn: () => getBackofficeCompanyMembers(empresa.id),
  })

  const correr = async (accion: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError("")
    setOcupado(true)
    const resultado = await accion().catch(() => ({ ok: false as const, error: "No pudimos guardar el cambio. Probá de nuevo." }))
    setOcupado(false)
    if (!resultado.ok) {
      setError(resultado.error)
      return
    }
    setSumando(null)
    void invalidar()
  }
  const sumar = (persona: BackofficeOwnerCandidate, rol: BackofficeCompanyRole) =>
    correr(() => addBackofficeCompanyMember(empresa.id, persona.id, rol))

  if (query.isPending) return <Skeleton className="h-48" />
  if (query.isError) {
    return (
      <Notice
        tone="danger"
        action={
          <Button variant="outline" size="compact" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        }
      >
        No pudimos cargar las personas.
      </Notice>
    )
  }

  return (
    <div className="flex flex-col gap-block">
      <p className="text-meta text-ink-muted">
        {formatCompanyRole("owner")} y {formatCompanyRole("admin")} acceden a todas las obras. No van al equipo ni ocupan lugar del plan. Los demás entran solo a las obras que les elijas.
      </p>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {COMPANY_ROLES.map((rol) => {
        const nombre = formatCompanyRole(rol)
        const personas = query.data.filter((m) => m.role === rol)
        return (
          <section key={rol} aria-label={nombre} className="flex flex-col gap-compact">
            <div className="flex items-center justify-between gap-snug">
              <h3 className="text-label">
                {nombre} <span className="font-regular text-ink-muted">{personas.length}</span>
              </h3>
              <Button variant="ghost" size="compact" disabled={ocupado} onClick={() => setSumando(sumando === rol ? null : rol)}>
                {sumando === rol ? null : <Icon icon={UserPlus} size="xs" />} {sumando === rol ? "Cancelar" : "Sumar"}
                <span className="sr-only"> {nombre}</span>
              </Button>
            </div>
            {sumando === rol ? (
              <>
                {rol === "owner" && personas.length > 0 ? (
                  <p className="text-meta text-ink-muted">Quien es {nombre} hoy pasa a ser {formatCompanyRole("admin")}.</p>
                ) : null}
                <BuscarPersona
                  label={`Buscar a quién sumar como ${nombre}`}
                  autoFocus
                  disabled={ocupado}
                  buscar={(texto) => searchBackofficeMemberCandidates(texto, { companyId: empresa.id, role: rol })}
                  onElegir={(persona) => {
                    // Dueño y Admin entran a todas las obras; a los demás se les eligen.
                    if (entraATodas(rol)) void sumar(persona, rol)
                    else {
                      setSumando(null)
                      setVincular({ persona, rol })
                    }
                  }}
                />
              </>
            ) : null}
            {personas.length === 0 ? (
              <p className="text-meta text-ink-muted">Nadie todavía.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
                {personas.map((m) => (
                  <li key={m.id} className="flex items-center gap-compact px-snug py-compact">
                    <Avatar name={m.name} size="sm" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <LinkAFicha tipo="usuarios" id={m.userId}>{m.name}</LinkAFicha>
                      <span className="truncate text-meta text-ink-muted">{m.email}</span>
                    </span>
                    <IconButton icon={X} label={`Quitar a ${m.name} de ${nombre}`} size="compact" disabled={ocupado} onClick={() => setQuitar(m)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
      {vincular ? (
        <VincularUsuario
          usuario={{ id: vincular.persona.id, nombre: vincular.persona.name, email: vincular.persona.email }}
          empresa={{ id: empresa.id, name: empresa.name, rol: vincular.rol }}
          onClose={() => setVincular(null)}
        />
      ) : null}
      <ConfirmDialog
        open={quitar !== null}
        onOpenChange={(abierto) => (abierto ? null : setQuitar(null))}
        title={`¿Quitar a ${quitar?.name ?? ""} de ${empresa.name}?`}
        description="Deja de ser parte de la empresa. Si está en el equipo de alguna obra, sigue ahí: se quita desde la obra."
        confirmLabel="Quitar"
        tone="danger"
        onConfirm={() => (quitar ? correr(() => removeBackofficeCompanyMember(empresa.id, quitar.id)) : undefined)}
      />
    </div>
  )
}
