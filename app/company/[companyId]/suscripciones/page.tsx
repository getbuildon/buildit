import { notFound } from "next/navigation"
import { getCompanySubscriptionsData } from "./actions"
import { SuscripcionesView } from "./SuscripcionesView"
import { SuscripcionesConApi } from "@/components/empresa/SuscripcionesConApi"

type PageProps = {
  params: Promise<{ companyId: string }>
}

export default async function SuscripcionesPage({ params }: PageProps) {
  if (process.env.NEXT_PUBLIC_API_URL?.trim()) return <SuscripcionesConApi />

  const { companyId } = await params
  const data = await getCompanySubscriptionsData(companyId)

  if (!data) {
    notFound()
  }

  return <SuscripcionesView subscriptions={data.subscriptions} />
}
