import { redirect } from "next/navigation"

import { MensajeDeAcceso } from "@/components/acceso/MensajeDeAcceso"
import { RegisterConfirmView } from "@/components/auth/RegisterConfirmView"
import { REGISTER_CONFIRM_PATH } from "@/lib/auth/registerConfirmPath"
import { createAdminClient } from "@/utils/supabase/admin"
import { createClient } from "@/utils/supabase/server"

export default async function RegisterConfirmPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect(
      `/acceso-equipo?next=${encodeURIComponent(REGISTER_CONFIRM_PATH)}`,
    )
  }

  const admin = createAdminClient()
  const { data: profile } = await admin
    .from("profiles")
    .select("first_name, last_name, email")
    .eq("id", user.id)
    .maybeSingle()

  if (!profile) {
    return (
      <MensajeDeAcceso
        title="No pudimos cargar tu cuenta"
        description="El enlace expiró o no coincide con tu sesión. Abrí el correo de invitación nuevamente o pedí ayuda al administrador."
      />
    )
  }

  return (
    <RegisterConfirmView
      firstName={profile.first_name ?? ""}
      lastName={profile.last_name ?? ""}
      email={profile.email}
    />
  )
}
