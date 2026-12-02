"use client"

import { useParams } from "next/navigation"

import { SuscripcionesView } from "@/app/company/[companyId]/suscripciones/SuscripcionesView"
import { useEmpresa } from "@/components/empresa/EmpresaEnElNavegador"

/** Suscripciones con la misma lectura que el marco de la empresa (no viaja dos veces). */
export function SuscripcionesConApi() {
  const { companyId } = useParams<{ companyId: string }>()
  const empresa = useEmpresa(companyId)
  if (!empresa.data) return null
  return <SuscripcionesView subscriptions={empresa.data.suscripciones} />
}
