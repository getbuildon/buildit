"use client"

import { useState } from "react"

import type { BackofficeCompanyRow } from "@/app/backoffice/empresas/actions"
import { DatosDeEmpresa } from "@/app/backoffice/empresas/DatosDeEmpresa"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"

const FORMULARIO = "datos-de-la-empresa"

/** Alta de una empresa o edición de sus datos. */
export function DialogoDeEmpresa({ empresa, onClose }: { empresa: BackofficeCompanyRow | null; onClose: () => void }) {
  const toast = useToast()
  const [guardando, setGuardando] = useState(false)
  return (
    <Dialog open onOpenChange={(abierto) => (abierto || guardando ? null : onClose())}>
      <DialogContent
        title={empresa ? "Editar empresa" : "Nueva empresa"}
        description={empresa ? "Actualizá los datos de la empresa." : "Completá los datos para registrar una nueva empresa."}
        footer={
          <>
            <Button variant="outline" disabled={guardando} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form={FORMULARIO} loading={guardando} loadingLabel="Guardando">
              {empresa ? "Guardar cambios" : "Crear empresa"}
            </Button>
          </>
        }
      >
        <DatosDeEmpresa
          id={FORMULARIO}
          empresa={empresa}
          onGuardando={setGuardando}
          onListo={() => {
            toast.success(empresa ? "Cambios guardados." : "Empresa creada.")
            onClose()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
