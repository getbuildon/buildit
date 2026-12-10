"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import {
  aceptarMiInvitacion,
  getMisInvitacionesPendientes,
  rechazarMiInvitacion,
  type MiInvitacionPendiente,
} from "@/app/invite/setup/actions"
import { useEntrarALaObra } from "@/components/invite/useEntrarALaObra"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/context/AuthContextSupabase"
import { Button } from "@/library/atoms/button/Button"
import { cn } from "@/library/lib/cn"
import { Notice } from "@/library/molecules/notice/Notice"

const claveDeInvitaciones = (userId: string) => ["mis-invitaciones-pendientes", userId] as const

function Texto({ invitacion }: { invitacion: MiInvitacionPendiente }) {
  const dato = (texto: string) => <strong className="font-medium">{texto}</strong>
  return (
    <>
      {dato(invitacion.inviterName)} te invitó a {dato(invitacion.projectName)}
      {invitacion.organizationName ? <> de {dato(invitacion.organizationName)}</> : null}
      {invitacion.esCliente ? (
        invitacion.unidades.length ? (
          <> como cliente de la unidad {dato(invitacion.unidades.join(", "))}.</>
        ) : (
          <> como cliente.</>
        )
      ) : (
        <>
          {" "}
          como {dato(invitacion.userTypeLabel)}, con el rol de {dato(invitacion.roleLabel)}.
        </>
      )}
    </>
  )
}

function AvisoDeInvitacion({ invitacion, alResolver }: { invitacion: MiInvitacionPendiente; alResolver: () => void }) {
  const entrar = useEntrarALaObra()
  const toast = useToast()
  const [enCurso, setEnCurso] = useState<"aceptar" | "rechazar" | null>(null)

  const aceptar = async () => {
    setEnCurso("aceptar")
    const resultado = await aceptarMiInvitacion(invitacion.id).catch(() => ({
      ok: false as const,
      error: "No pudimos aceptar la invitación. Probá de nuevo.",
    }))
    if (resultado.ok) {
      // Se saca de la lista guardada antes de ir a la obra: si no, la obra la vuelve a mostrar.
      alResolver()
      entrar(resultado.redirectTo)
      return
    }
    toast.error(resultado.error)
    setEnCurso(null)
  }

  const rechazar = async () => {
    setEnCurso("rechazar")
    const resultado = await rechazarMiInvitacion(invitacion.id).catch(() => ({
      ok: false as const,
      error: "No pudimos rechazar la invitación. Probá de nuevo.",
    }))
    setEnCurso(null)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success("Rechazaste la invitación.")
    alResolver()
  }

  return (
    <Notice
      tone="info"
      title="Tenés una invitación"
      action={
        <>
          <Button
            size="compact"
            loading={enCurso === "aceptar"}
            loadingLabel="Aceptando"
            disabled={enCurso !== null}
            onClick={() => void aceptar()}
          >
            Aceptar
          </Button>
          <Button
            size="compact"
            variant="ghost"
            loading={enCurso === "rechazar"}
            loadingLabel="Rechazando"
            disabled={enCurso !== null}
            onClick={() => void rechazar()}
          >
            Rechazar
          </Button>
        </>
      }
    >
      <Texto invitacion={invitacion} />
    </Notice>
  )
}

/**
 * Invitaciones a obras que esperan a la persona que entró, para aceptarlas sin el link del mail.
 * No ocupa lugar si no hay ninguna.
 */
export function InvitacionesPendientes({ className }: { className?: string }) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: claveDeInvitaciones(userId),
    queryFn: getMisInvitacionesPendientes,
    enabled: Boolean(userId),
    // Siempre se pregunta de nuevo al servidor al aparecer: una invitación vieja no puede quedar a la vista.
    staleTime: 0,
    refetchOnMount: "always",
  })

  if (!data?.length) return null

  const sacar = (id: string) =>
    queryClient.setQueryData<MiInvitacionPendiente[]>(claveDeInvitaciones(userId), (lista) =>
      (lista ?? []).filter((inv) => inv.id !== id),
    )

  return (
    <div className={cn("flex w-full flex-col gap-snug text-left", className)}>
      {data.map((invitacion) => (
        <AvisoDeInvitacion key={invitacion.id} invitacion={invitacion} alResolver={() => sacar(invitacion.id)} />
      ))}
    </div>
  )
}
