"use client"

import { useQueryClient } from "@tanstack/react-query"
import { CheckCircle2 } from "lucide-react"
import { useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { invalidateHomeProjects } from "@/lib/home/invalidateHomeQueries"
import { projectHref } from "@/lib/project/routes"

type CreateProjectSuccessPanelProps = {
  projectId: string
  projectName: string
}

/**
 * La obra ya se creó: un diálogo sin salida que no sea entrar a la obra (no se cierra
 * con Escape ni tocando afuera). El diálogo bloquea el scroll de la página de atrás.
 */
export function CreateProjectSuccessPanel({
  projectId,
  projectName,
}: CreateProjectSuccessPanelProps) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const goToProject = useCallback(() => {
    void invalidateHomeProjects(queryClient)
    router.push(projectHref(projectId))
    router.refresh()
  }, [queryClient, router, projectId])

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent
        size="narrow"
        hideClose
        title="¡Obra creada!"
        description={
          <>
            La obra <span className="font-medium text-ink">{projectName}</span> se creó y
            está lista para empezar.
          </>
        }
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        footer={
          <Button size="large" fullWidth onClick={goToProject}>
            Entrar a la obra
          </Button>
        }
      >
        <span className="mx-auto grid size-20 place-items-center rounded-pill bg-fn-ok-canvas text-fn-ok">
          <Icon icon={CheckCircle2} size="lg" />
        </span>
      </DialogContent>
    </Dialog>
  )
}
