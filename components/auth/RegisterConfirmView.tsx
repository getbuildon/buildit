"use client"

import { useRouter } from "next/navigation"

import { completeRegisterSetup } from "@/app/register/confirm/actions"
import { CrearContrasena } from "@/components/acceso/CrearContrasena"
import { BienvenidaDeAcceso } from "@/components/acceso/MensajeDeAcceso"

type RegisterConfirmViewProps = {
  firstName: string
  lastName: string
  email: string
}

export function RegisterConfirmView({ firstName, lastName, email }: RegisterConfirmViewProps) {
  const router = useRouter()

  const guardar = async (password: string) => {
    const resultado = await completeRegisterSetup(password)
    if (resultado.ok) router.replace("/home")
    return resultado
  }

  return (
    <BienvenidaDeAcceso
      persona={[firstName, lastName].filter(Boolean).join(" ").trim() || email}
      saludo={firstName.trim() || email}
      description="Confirmá tu registro creando una contraseña para acceder a BuildOn."
    >
      <CrearContrasena
        boton="Confirmar registro"
        cargando="Guardando"
        errorGeneral="No pudimos completar el registro. Intentá de nuevo."
        guardar={guardar}
        email={email}
      />
      <p className="text-center text-body text-ink-muted">
        Tu cuenta <strong className="font-medium break-words text-ink">{email}</strong> quedará activa cuando guardes tu contraseña.
      </p>
    </BienvenidaDeAcceso>
  )
}
