"use server"

import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { createAdminClient } from "@/utils/supabase/admin"

export type TotalesDeCobranza = { porMes: number; deuda: number; obrasConDeuda: number; empresasConDeuda: number }

/** Las suscripciones son por obra: lo que se factura por mes y lo que se debe, sumando todas. */
export async function getTotalesDeCobranza(): Promise<TotalesDeCobranza> {
  await requireBackofficeUser()
  const { data, error } = await createAdminClient().rpc("backoffice_totales_de_cobranza")
  if (error) throw new Error(error.message)
  return data as TotalesDeCobranza
}
