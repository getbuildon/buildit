"use client"

import { completeInvitationSetup, type InvitationSetupData } from "@/app/invite/setup/actions"
import { CrearContrasena } from "@/components/acceso/CrearContrasena"
import { BienvenidaDeAcceso } from "@/components/acceso/MensajeDeAcceso"
import { InvitacionAObra } from "@/components/invite/InvitacionAObra"
import { useEntrarALaObra } from "@/components/invite/useEntrarALaObra"

/** Invitación para alguien sin cuenta: crea la contraseña y entra a la obra. */
export function InviteSetupView({ data }: { data: InvitationSetupData }) {
  const entrar = useEntrarALaObra()

  const guardar = async (password: string) => {
    const resultado = await completeInvitationSetup(data.invitationId, data.token, password)
    if (resultado.ok) entrar(resultado.redirectTo)
    return resultado
  }

  return (
    <BienvenidaDeAcceso
      persona={`${data.firstName} ${data.lastName}`.trim() || data.email}
      saludo={data.firstName}
      description={<InvitacionAObra data={data} paso="Creá tu contraseña para ingresar al proyecto." />}
    >
      <CrearContrasena
        boton="Configurar contraseña"
        cargando="Configurando"
        errorGeneral="No pudimos completar la configuración. Intentá de nuevo."
        guardar={guardar}
        email={data.email}
      />
    </BienvenidaDeAcceso>
  )
}
