"use client"

import { useState } from "react"

import { confirmInvitationAcceptance, type InvitationSetupData } from "@/app/invite/setup/actions"
import { BienvenidaDeAcceso } from "@/components/acceso/MensajeDeAcceso"
import { InvitacionAObra } from "@/components/invite/InvitacionAObra"
import { Button } from "@/library/atoms/button/Button"
import { Notice } from "@/library/molecules/notice/Notice"
import { useEntrarALaObra } from "@/components/invite/useEntrarALaObra"

/** Invitación para alguien que ya tiene cuenta y entró con ella: acepta y va a la obra. */
export function InviteConfirmView({ data }: { data: InvitationSetupData }) {
  const entrar = useEntrarALaObra()
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const aceptar = async () => {
    setError("")
    setLoading(true)
    const resultado = await confirmInvitationAcceptance(data.invitationId, data.token).catch(() => ({
      ok: false as const,
      error: "No pudimos aceptar la invitación. Intentá de nuevo.",
    }))
    if (resultado.ok) {
      entrar(resultado.redirectTo)
      return
    }
    setError(resultado.error)
    setLoading(false)
  }

  return (
    <BienvenidaDeAcceso
      persona={`${data.firstName} ${data.lastName}`.trim() || data.email}
      saludo={data.firstName}
      description={<InvitacionAObra data={data} paso="Ya tenés una cuenta. Confirmá para unirte a este proyecto." />}
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button variant="ink" fullWidth loading={loading} loadingLabel="Confirmando" onClick={() => void aceptar()}>
        Aceptar invitación
      </Button>
    </BienvenidaDeAcceso>
  )
}
