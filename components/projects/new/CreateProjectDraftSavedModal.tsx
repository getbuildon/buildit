"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Save } from "lucide-react"
import { useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { invalidateHomeProjects } from "@/lib/home/invalidateHomeQueries"

type CreateProjectDraftSavedModalProps = {
  open: boolean
}

/**
 * El borrador quedó guardado. Como hasta ahora, la única salida es volver al inicio:
 * no se cierra con Escape ni tocando afuera.
 */
export function CreateProjectDraftSavedModal({ open }: CreateProjectDraftSavedModalProps) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const goToDashboard = useCallback(() => {
    void invalidateHomeProjects(queryClient)
    router.push("/home")
    router.refresh()
  }, [queryClient, router])

  return (
    <Dialog open={open}>
      <DialogContent
        size="narrow"
        hideClose
        title="Borrador guardado"
        description="Podés continuar la configuración cuando quieras."
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        footer={
          <Button size="large" fullWidth onClick={goToDashboard}>
            Volver al inicio
          </Button>
        }
      >
        <span className="mx-auto grid size-20 place-items-center rounded-pill bg-action-soft text-action-text">
          <Icon icon={Save} size="lg" />
        </span>
      </DialogContent>
    </Dialog>
  )
}
