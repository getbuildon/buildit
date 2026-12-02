import { redirect } from "next/navigation"

import { CerrarSesionYSeguir } from "@/components/acceso/CerrarSesionYSeguir"
import { MensajeDeAcceso } from "@/components/acceso/MensajeDeAcceso"
import { InviteConfirmView } from "@/components/invite/InviteConfirmView"
import { InviteSetupView } from "@/components/invite/InviteSetupView"
import { getInvitationAcceptContext } from "./actions"

type PageProps = {
  searchParams: Promise<{ invitation?: string; token?: string }>
}

function InvalidInvitation() {
  return (
    <MensajeDeAcceso
      title="Invitación no válida"
      description="El enlace expiró, ya fue usado o no coincide con tu sesión. Abrí el correo de invitación nuevamente o pedí una nueva invitación al administrador del proyecto."
    />
  )
}

function WrongAccount({ email }: { email: string }) {
  return (
    <MensajeDeAcceso
      title="Sesión incorrecta"
      description={`Esta invitación es para ${email}. Cerrá sesión e ingresá con ese correo para aceptarla.`}
    >
      <CerrarSesionYSeguir />
    </MensajeDeAcceso>
  )
}

export default async function InviteSetupPage({ searchParams }: PageProps) {
  const { invitation: invitationId, token } = await searchParams
  const id = invitationId?.trim()
  const rawToken = token?.trim()

  if (!id || !rawToken) {
    return <InvalidInvitation />
  }

  const context = await getInvitationAcceptContext(id, rawToken)

  if (context.status === "invalid") {
    return <InvalidInvitation />
  }

  if (context.status === "wrong_account") {
    return <WrongAccount email={context.email} />
  }

  if (context.status === "login_required") {
    redirect(`/acceso-equipo?next=${encodeURIComponent(context.nextPath)}`)
  }

  if (context.mode === "confirm") {
    return <InviteConfirmView data={context.data} />
  }

  return <InviteSetupView data={context.data} />
}
