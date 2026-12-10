"use client"

import { useState, type FormEvent } from "react"

import { updateBackofficeProject, type BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { DatosDeObra, erroresDeObra, valorDeObra, type ErroresDeObra } from "@/app/backoffice/proyectos/DatosDeObra"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { Notice } from "@/library/molecules/notice/Notice"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"

const FORMULARIO = "datos-de-la-obra"

/** Editar los datos de una obra (la suscripción se cambia aparte). */
export function DialogoDeObra({ obra, onClose }: { obra: BackofficeProjectRow; onClose: () => void }) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [valor, setValor] = useState(() => valorDeObra(obra))
  const [errores, setErrores] = useState<ErroresDeObra>({})
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)

  const guardar = async (event: FormEvent) => {
    event.preventDefault()
    if (guardando) return
    setError("")
    const nuevos = erroresDeObra(valor)
    setErrores(nuevos)
    if (Object.values(nuevos).some(Boolean)) return
    setGuardando(true)
    const resultado = await updateBackofficeProject(obra.id, {
      name: valor.name,
      companyId: valor.company!.id,
      location: valor.location,
      ubicacion: valor.ubicacion,
      status: valor.status,
      totalSurfaceM2: valor.totalSurfaceM2,
    }).catch(() => ({ ok: false as const, error: "No pudimos guardar la obra. Probá de nuevo." }))
    setGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    toast.success("Cambios guardados.")
    void invalidar()
    onClose()
  }

  return (
    <Dialog open onOpenChange={(abierto) => (abierto || guardando ? null : onClose())}>
      <DialogContent
        title="Editar obra"
        description="Los datos de la obra. La suscripción se cambia en su ficha."
        footer={
          <>
            <Button variant="outline" disabled={guardando} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form={FORMULARIO} loading={guardando} loadingLabel="Guardando">
              Guardar cambios
            </Button>
          </>
        }
      >
        <form id={FORMULARIO} onSubmit={guardar} noValidate className="flex flex-col gap-group">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <DatosDeObra
            valor={valor}
            errores={errores}
            editando
            onCambiar={(v) => {
              setValor(v)
              setErrores({})
            }}
          />
        </form>
      </DialogContent>
    </Dialog>
  )
}
