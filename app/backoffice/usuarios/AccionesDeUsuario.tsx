"use client"

import { irEnElBackoffice } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { Mail, MoreHorizontal, Trash2, UserCheck } from "lucide-react"
import { useState } from "react"

import { reenviarInvitacionDeCuenta } from "@/app/backoffice/altas"
import { confirmBackofficeUser, deleteBackofficeUser, type BackofficeUserRow } from "@/app/backoffice/usuarios/actions"
import { nombreDeUsuario } from "@/app/backoffice/usuarios/nombreDeUsuario"
import { useToast } from "@/components/ui/toast"
import { IconButton } from "@/library/atoms/button/IconButton"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { backofficeHref } from "@/lib/backoffice/navigation"

/** Reenviar la invitación, confirmar o eliminar una cuenta: en la lista y en la ficha. */
export function AccionesDeUsuario({ usuario, volverAlBorrar = false }: { usuario: BackofficeUserRow; volverAlBorrar?: boolean }) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [accion, setAccion] = useState<"confirmar" | "eliminar" | null>(null)
  const [reenviando, setReenviando] = useState(false)
  const nombre = nombreDeUsuario(usuario)

  const reenviar = async () => {
    setReenviando(true)
    const resultado = await reenviarInvitacionDeCuenta(usuario.id).catch(() => ({ ok: false as const, error: "No pudimos reenviar el correo. Probá de nuevo." }))
    setReenviando(false)
    if (resultado.ok) toast.success(`Reenviamos el correo a ${usuario.email}.`)
    else toast.error(resultado.error)
  }

  const ejecutar = async () => {
    const eliminar = accion === "eliminar"
    const resultado = await (eliminar ? deleteBackofficeUser(usuario.id) : confirmBackofficeUser(usuario.id)).catch(() => ({
      ok: false as const,
      error: "No pudimos hacer el cambio. Probá de nuevo.",
    }))
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success(eliminar ? "Cuenta eliminada." : "Cuenta confirmada.")
    if (eliminar && volverAlBorrar) irEnElBackoffice(backofficeHref("usuarios"), { reemplazar: true })
    void invalidar()
  }

  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label={`Acciones de ${nombre}`} size="compact" tooltip={false} />
        </MenuTrigger>
        <MenuContent>
          {usuario.isActive ? null : (
            <>
              <MenuItem icon={Mail} disabled={reenviando} onSelect={() => void reenviar()}>
                Reenviar invitación
              </MenuItem>
              <MenuItem icon={UserCheck} onSelect={() => setAccion("confirmar")}>
                Confirmar cuenta
              </MenuItem>
              <MenuSeparator />
            </>
          )}
          <MenuItem icon={Trash2} tone="danger" onSelect={() => setAccion("eliminar")}>
            Eliminar cuenta
          </MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={accion !== null}
        onOpenChange={(abierto) => (abierto ? null : setAccion(null))}
        title={accion === "confirmar" ? `¿Confirmar la cuenta de ${nombre}?` : `¿Eliminar la cuenta de ${nombre}?`}
        description={accion === "confirmar" ? "Queda confirmada sin que la persona abra el correo." : "Esta acción no se puede deshacer."}
        confirmLabel={accion === "confirmar" ? "Confirmar cuenta" : "Eliminar cuenta"}
        tone={accion === "confirmar" ? "action" : "danger"}
        onConfirm={ejecutar}
      />
    </>
  )
}
