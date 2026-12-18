"use client"

import { useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"

import { crearObraConEmpresa } from "@/app/backoffice/altas"
import {
  aEmpresaNueva,
  CamposDeEmpresaNueva,
  empresaNuevaVacia,
  erroresDeEmpresaNueva,
  type ErroresDeEmpresaNueva,
  type ValorDeEmpresaNueva,
} from "@/app/backoffice/proyectos/CamposDeEmpresaNueva"
import { createBackofficeProject } from "@/app/backoffice/proyectos/actions"
import { leerPlanes } from "@/lib/api/backoffice"
import { CamposDeSuscripcion, suscripcionVacia } from "@/app/backoffice/proyectos/CamposDeSuscripcion"
import { DatosDeObra, erroresDeObra, valorDeObra, type ErroresDeObra } from "@/app/backoffice/proyectos/DatosDeObra"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { EsqueletoDeSuscripcion } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { Notice } from "@/library/molecules/notice/Notice"
import { Sheet, SheetContent } from "@/library/organisms/sheet/Sheet"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { normalizeProjectSubscriptionInput } from "@/lib/backoffice/projectSubscriptionForm"

const FORMULARIO = "nueva-obra"

export function usePlanes() {
  return useQuery({ queryKey: [...backofficeQueryKeys.all, "planes"], queryFn: () => leerPlanes(), staleTime: 10 * 60_000 })
}

/** Alta de una obra con su suscripción. */
export function NuevaObra({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const planes = usePlanes()
  const [obra, setObra] = useState(() => valorDeObra(null))
  const [suscripcion, setSuscripcion] = useState(suscripcionVacia)
  const [empresaNueva, setEmpresaNueva] = useState<ValorDeEmpresaNueva | null>(null)
  const [erroresDeEmpresa, setErroresDeEmpresa] = useState<ErroresDeEmpresaNueva>({})
  const [errores, setErrores] = useState<ErroresDeObra>({})
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)

  const crear = async (event: FormEvent) => {
    event.preventDefault()
    if (guardando) return
    setError("")
    const nuevos = { ...erroresDeObra(obra), ...(empresaNueva ? { company: undefined } : {}) }
    const deEmpresa = empresaNueva ? erroresDeEmpresaNueva(empresaNueva) : {}
    setErrores(nuevos)
    setErroresDeEmpresa(deEmpresa)
    if ([...Object.values(nuevos), ...Object.values(deEmpresa)].some(Boolean)) return
    const revisada = normalizeProjectSubscriptionInput(suscripcion)
    if (!revisada.ok) return setError(revisada.error)

    setGuardando(true)
    const datos = { name: obra.name, location: obra.location, ubicacion: obra.ubicacion, totalSurfaceM2: obra.totalSurfaceM2, subscription: suscripcion }
    const resultado = await (
      empresaNueva
        ? crearObraConEmpresa(datos, aEmpresaNueva(empresaNueva))
        : createBackofficeProject({ ...datos, companyId: obra.company!.id })
    ).catch(() => ({ ok: false as const, error: "No pudimos crear la obra. Fijate en la lista si quedó creada antes de repetirlo." }))
    setGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    toast.success(empresaNueva ? "Empresa y obra creadas." : "Obra creada.")
    void invalidar()
    onClose()
  }

  return (
    <Sheet open onOpenChange={(abierto) => (abierto || guardando ? null : onClose())}>
      <SheetContent
        title="Nueva obra"
        description="Los datos de la obra y su suscripción."
        className="sm:w-[min(92vw,36rem)]"
        footer={
          <>
            <Button variant="outline" disabled={guardando} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form={FORMULARIO} loading={guardando} loadingLabel="Creando" disabled={!planes.data}>
              Crear obra
            </Button>
          </>
        }
      >
        <form id={FORMULARIO} onSubmit={crear} noValidate className="flex flex-col gap-block p-group">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <DatosDeObra
            valor={obra}
            errores={errores}
            editando={false}
            onCrearEmpresa={(nombre) => {
              setObra((o) => ({ ...o, company: null }))
              setEmpresaNueva(empresaNuevaVacia(nombre))
              setErrores({})
            }}
            empresaNueva={
              empresaNueva ? (
                <CamposDeEmpresaNueva
                  valor={empresaNueva}
                  errores={erroresDeEmpresa}
                  onCambiar={(v) => {
                    setEmpresaNueva(v)
                    setErroresDeEmpresa({})
                  }}
                  onElegirExistente={(existente) => {
                    setEmpresaNueva(null)
                    if (existente) setObra((o) => ({ ...o, company: existente }))
                  }}
                />
              ) : undefined
            }
            onCambiar={(v) => {
              setObra(v)
              setErrores({})
            }}
          />
          <section aria-labelledby="suscripcion-nueva" className="flex flex-col gap-group border-t border-line pt-block">
            <h3 id="suscripcion-nueva" className="text-section">
              Suscripción
            </h3>
            {planes.data ? (
              <CamposDeSuscripcion valor={suscripcion} planes={planes.data} onCambiar={setSuscripcion} />
            ) : planes.isError ? (
              <Notice
                tone="danger"
                action={
                  <Button variant="outline" size="compact" onClick={() => void planes.refetch()}>
                    Reintentar
                  </Button>
                }
              >
                No pudimos cargar los planes.
              </Notice>
            ) : (
              <EsqueletoDeSuscripcion />
            )}
          </section>
        </form>
      </SheetContent>
    </Sheet>
  )
}
