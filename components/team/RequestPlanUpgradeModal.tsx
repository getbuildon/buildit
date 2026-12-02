"use client"

import { Send } from "lucide-react"
import { useState } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Textarea } from "@/library/atoms/input/Input"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"

import { useToast } from "@/components/ui/toast"
import { pedirMejoraDePlan } from "@/lib/api/equipo"
import { AVISO_SIN_SENAL_PARA_CAMBIOS, useEnLinea } from "@/lib/api/useEnLinea"
import type { ProjectUserType } from "@/lib/projects/createProjectDraft"

/**
 * Pedir una mejora de plan al administrador de la organización, por superficie (Configuración
 * y Crear obra) o por cupo de un tipo de usuario. Con la librería BuildOn; el pedido va por
 * el servidor de datos cuando está configurado (lib/api/equipo.ts) y necesita señal.
 */

type RequestPlanUpgradeModalProps = {
  projectId: string | null
  userType?: ProjectUserType | null
  surfaceLimit?: {
    planSurfaceMaxM2: number
    unitsSurfaceM2: number
  } | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RequestPlanUpgradeModal(props: RequestPlanUpgradeModalProps) {
  // Cada vez que se abre arranca de cero (comentario y error vacíos).
  return props.open ? <Contenido {...props} /> : null
}

function Contenido({ projectId, userType = null, surfaceLimit = null, open, onOpenChange }: RequestPlanUpgradeModalProps) {
  const toast = useToast()
  const enLinea = useEnLinea()
  const [comentario, setComentario] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState("")

  const enviar = async () => {
    if (enviando) return
    if (!projectId) {
      setError("Guardá el borrador del proyecto para poder solicitar la mejora del plan.")
      return
    }
    if (!surfaceLimit && !userType) return
    setEnviando(true)
    setError("")
    const resultado = await pedirMejoraDePlan(
      projectId,
      surfaceLimit
        ? {
            kind: "surface",
            planSurfaceMaxM2: surfaceLimit.planSurfaceMaxM2,
            unitsSurfaceM2: surfaceLimit.unitsSurfaceM2,
            comments: comentario.trim() || undefined,
          }
        : { kind: "userType", userType: userType!, comments: comentario.trim() || undefined },
    )
    setEnviando(false)
    if (!resultado.ok) {
      setError(resultado.error)
      return
    }
    toast.success("Solicitud enviada al administrador de la organización.")
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(abierto) => !enviando && onOpenChange(abierto)}>
      <DialogContent
        title="Solicitar mejora de plan"
        description="Vas a enviar una solicitud para mejorar el plan al administrador de la organización."
        footer={
          <>
            <Button variant="outline" disabled={enviando} onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              loading={enviando}
              loadingLabel="Enviando"
              disabled={!enLinea || (!userType && !surfaceLimit)}
              onClick={() => void enviar()}
            >
              <Icon icon={Send} size="xs" /> Enviar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-group">
          {!enLinea ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}
          <Field label="Comentarios" optional error={error || undefined}>
            <Textarea
              value={comentario}
              rows={3}
              placeholder="Agregá comentarios para el administrador…"
              onChange={(e) => {
                setComentario(e.target.value)
                if (error) setError("")
              }}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  )
}
