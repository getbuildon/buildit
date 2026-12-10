"use client"

import { irEnElBackoffice } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { Ban, MoreHorizontal, Receipt, Trash2 } from "lucide-react"
import { useState } from "react"

import { cancelBackofficeProjectSubscription, deleteBackofficeProject, type BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { useToast } from "@/components/ui/toast"
import { IconButton } from "@/library/atoms/button/IconButton"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { backofficeHref } from "@/lib/backoffice/navigation"

type Props = { obra: BackofficeProjectRow; onFacturacion?: () => void; volverAlBorrar?: boolean }

/** Facturación, cancelar la suscripción y eliminar: en la lista y en la ficha. */
export function AccionesDeObra({ obra, onFacturacion, volverAlBorrar = false }: Props) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [accion, setAccion] = useState<"cancelar" | "eliminar" | null>(null)
  const sePuedeCancelar = obra.planName != null && obra.subscriptionStatus !== "disabled"

  const ejecutar = async () => {
    const eliminar = accion === "eliminar"
    const resultado = await (eliminar ? deleteBackofficeProject(obra.id) : cancelBackofficeProjectSubscription(obra.id)).catch(() => ({
      ok: false as const,
      error: "No pudimos hacer el cambio. Probá de nuevo.",
    }))
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success(eliminar ? "Obra eliminada." : "Suscripción cancelada.")
    if (eliminar && volverAlBorrar) irEnElBackoffice(backofficeHref("proyectos"), { reemplazar: true })
    void invalidar()
  }

  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label={`Acciones de ${obra.name}`} size="compact" tooltip={false} />
        </MenuTrigger>
        <MenuContent>
          {onFacturacion ? (
            <MenuItem icon={Receipt} onSelect={onFacturacion}>
              Facturación
            </MenuItem>
          ) : null}
          <MenuItem icon={Ban} disabled={!sePuedeCancelar} onSelect={() => setAccion("cancelar")}>
            Cancelar suscripción
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={Trash2} tone="danger" onSelect={() => setAccion("eliminar")}>
            Eliminar
          </MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={accion !== null}
        onOpenChange={(abierto) => (abierto ? null : setAccion(null))}
        title={accion === "eliminar" ? `¿Eliminar ${obra.name}?` : `¿Cancelar la suscripción de ${obra.name}?`}
        description={
          accion === "eliminar"
            ? "Esta acción no se puede deshacer."
            : "La suscripción queda deshabilitada. Se siguen viendo los datos del plan, pero no se pueden modificar."
        }
        confirmLabel={accion === "eliminar" ? "Eliminar obra" : "Cancelar suscripción"}
        cancelLabel="Volver"
        tone="danger"
        onConfirm={ejecutar}
      />
    </>
  )
}
