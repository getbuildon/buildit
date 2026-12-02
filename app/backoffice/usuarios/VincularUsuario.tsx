"use client"

import { useState } from "react"

import { vincularPersona } from "@/app/backoffice/altas"
import type { EmpresaElegida } from "@/app/backoffice/proyectos/BuscarEmpresa"
import { aVinculos, SelectorDeVinculos, vinculosVacios } from "@/components/backoffice-shell/SelectorDeVinculos"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Notice } from "@/library/molecules/notice/Notice"
import { Sheet, SheetContent } from "@/library/organisms/sheet/Sheet"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { formatCompanyRole, type CompanyRole } from "@/lib/company/formatCompanyRole"

type Props = {
  usuario: { id: string; nombre?: string; firstName?: string; lastName?: string; email: string }
  /** Se suma desde la ficha de una empresa: ya está elegida, con su rol. */
  empresa?: EmpresaElegida & { rol: CompanyRole }
  onClose: () => void
}

/** Darle a alguien con cuenta un rol en una empresa y las obras que se elijan. */
export function VincularUsuario({ usuario, empresa, onClose }: Props) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [valor, setValor] = useState(() => ({ ...vinculosVacios(empresa ?? null), ...(empresa ? { rolDeEmpresa: empresa.rol } : {}) }))
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)
  const nombre = usuario.nombre || [usuario.firstName, usuario.lastName].filter(Boolean).join(" ").trim() || usuario.email

  const guardar = async () => {
    setError("")
    setGuardando(true)
    const resultado = await vincularPersona(usuario.id, aVinculos(valor)).catch(() => ({
      ok: false as const,
      error: "No pudimos guardar el cambio. Probá de nuevo.",
    }))
    setGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    toast.success("Accesos guardados.")
    void invalidar()
    onClose()
  }

  return (
    <Sheet open onOpenChange={(abierto) => (abierto || guardando ? null : onClose())}>
      <SheetContent
        title={empresa ? `Sumar a ${nombre}` : `Sumar a ${nombre} a una empresa u obras`}
        description={empresa ? `Como ${formatCompanyRole(empresa.rol)} de ${empresa.name}. Elegí a qué obras entra.` : undefined}
        className="sm:w-[min(92vw,34rem)]"
        footer={
          <>
            <Button variant="outline" disabled={guardando} onClick={onClose}>
              Cancelar
            </Button>
            <Button loading={guardando} loadingLabel="Guardando" onClick={() => void guardar()}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-group p-group">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <SelectorDeVinculos valor={valor} onCambiar={setValor} empresaFija={empresa !== undefined} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
