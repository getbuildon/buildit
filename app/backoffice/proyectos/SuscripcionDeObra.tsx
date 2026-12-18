"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { saveBackofficeProjectSubscription } from "@/app/backoffice/proyectos/actions"
import { leerSuscripcionDeObra } from "@/lib/api/backoffice"
import { CamposDeSuscripcion, suscripcionVacia, type ValorDeSuscripcion } from "@/app/backoffice/proyectos/CamposDeSuscripcion"
import { usePlanes } from "@/app/backoffice/proyectos/NuevaObra"
import { Prorrateo } from "@/app/backoffice/proyectos/Prorrateo"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { EsqueletoDeSuscripcion } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { Notice } from "@/library/molecules/notice/Notice"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import {
  normalizeProjectSubscriptionInput,
  subscriptionFormValueFromDetails,
  type BackofficeProjectSubscriptionDetails,
  type BackofficeSubscriptionPlanOption,
} from "@/lib/backoffice/projectSubscriptionForm"

/** El plan de una obra: verlo, cambiarlo (con el prorrateo a la vista) o crearlo si no tiene. */
export function SuscripcionDeObra({ obraId }: { obraId: string }) {
  const planes = usePlanes()
  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "suscripcion", obraId],
    queryFn: () => leerSuscripcionDeObra(obraId),
  })

  if (planes.isError || query.isError) {
    return (
      <Notice
        tone="danger"
        action={
          <Button
            variant="outline"
            size="compact"
            onClick={() => {
              void planes.refetch()
              void query.refetch()
            }}
          >
            Reintentar
          </Button>
        }
      >
        No pudimos cargar la suscripción.
      </Notice>
    )
  }
  if (!planes.data || query.data === undefined) {
    return (
      <div className="flex flex-col gap-group">
        <EsqueletoDeSuscripcion />
        <Skeleton className="h-control w-36" />
      </div>
    )
  }
  // Con cada cambio guardado el formulario arranca de lo que quedó.
  return <Formulario key={JSON.stringify(query.data)} obraId={obraId} planes={planes.data} actual={query.data} />
}

function Formulario({
  obraId,
  planes,
  actual,
}: {
  obraId: string
  planes: BackofficeSubscriptionPlanOption[]
  actual: BackofficeProjectSubscriptionDetails | null
}) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [inicial] = useState<ValorDeSuscripcion>(() => (actual ? subscriptionFormValueFromDetails(actual) : suscripcionVacia()))
  const [valor, setValor] = useState(inicial)
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)
  const cancelada = actual?.status === "cancelled"
  const cambio = JSON.stringify(valor) !== JSON.stringify(inicial)

  const guardar = async () => {
    setError("")
    const revisada = normalizeProjectSubscriptionInput(valor)
    if (!revisada.ok) return setError(revisada.error)
    setGuardando(true)
    const resultado = await saveBackofficeProjectSubscription(obraId, valor).catch(() => ({
      ok: false as const,
      error: "No pudimos guardar el cambio. Fijate en la facturación si quedó anotado antes de repetirlo.",
    }))
    setGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    toast.success(actual ? "Suscripción actualizada." : "Suscripción creada.")
    void invalidar()
  }

  return (
    <div className="flex flex-col gap-group">
      {cancelada ? <Notice tone="caution">Esta suscripción fue cancelada. Los datos del plan no se pueden modificar.</Notice> : null}
      {actual ? null : <Notice>Esta obra todavía no tiene suscripción.</Notice>}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <CamposDeSuscripcion
        valor={valor}
        planes={actual?.plan.isCustom && !planes.some((p) => p.id === actual.plan.id) ? [...planes, actual.plan] : planes}
        onCambiar={(v) => {
          setValor(v)
          setError("")
        }}
        editando={actual !== null}
        disabled={cancelada || guardando}
      />
      {actual && !cancelada && cambio ? <Prorrateo obraId={obraId} valor={valor} /> : null}
      {cancelada ? null : (
        <div className="flex gap-compact">
          <Button disabled={!cambio && actual !== null} loading={guardando} loadingLabel="Guardando" onClick={() => void guardar()}>
            {actual ? "Guardar cambios" : "Crear suscripción"}
          </Button>
          {cambio && actual ? (
            <Button variant="outline" disabled={guardando} onClick={() => setValor(inicial)}>
              Descartar
            </Button>
          ) : null}
        </div>
      )}
    </div>
  )
}
