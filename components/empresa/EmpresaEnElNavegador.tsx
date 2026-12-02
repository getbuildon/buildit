"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, ArrowLeft } from "lucide-react"
import { useEffect, type ReactNode } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"

import { CompanyWorkspace } from "@/components/company-shell/CompanyWorkspace"
import { CompanyWorkspaceSkeleton } from "@/components/company-shell/CompanyWorkspaceSkeleton"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { leerEmpresa, type EmpresaApi } from "@/lib/api/empresa"
import type { Arranque } from "@/lib/api/tipos"
import { useLectura } from "@/lib/api/useLectura"
import { getLoginAudienceFromDocument, loginPathForAudience } from "@/lib/auth/loginAudience"
import { formatCompanyRole } from "@/lib/company/formatCompanyRole"
import { getUserInitials } from "@/lib/profile/userInitials"

/** La lectura del área de la empresa, compartida por el marco y sus pantallas. */
export function useEmpresa(companyId: string) {
  const { user } = useAuth()
  return useQuery<EmpresaApi>({
    queryKey: claves.empresa(user?.id ?? "", companyId),
    queryFn: () => leerEmpresa(companyId),
    enabled: Boolean(user?.id && companyId),
    staleTime: FRESCO_MS.empresa,
    gcTime: 30 * 60_000,
    networkMode: "always",
  })
}

/**
 * El marco de la empresa armado en el navegador, sin consultas en el servidor de Next:
 * los datos de la empresa salen del servidor de datos (con copia en el dispositivo) y
 * los tuyos, del arranque que ya guardó el inicio.
 */
export function EmpresaEnElNavegador({ children }: { children: ReactNode }) {
  const { companyId } = useParams<{ companyId: string }>()
  const router = useRouter()
  const { user, loading } = useAuth()
  const empresa = useEmpresa(companyId)
  const arranque = useLectura<Arranque>({
    clave: claves.arranque(user?.id ?? ""),
    ruta: "/arranque",
    userId: user?.id ?? "",
    frescoMs: FRESCO_MS.arranque,
  })

  const sinSesion = !loading && !user
  useEffect(() => {
    if (sinSesion) router.replace(loginPathForAudience(getLoginAudienceFromDocument() ?? "equipo"))
  }, [sinSesion, router])

  if (loading || sinSesion || (!empresa.data && !empresa.isError)) return <CompanyWorkspaceSkeleton />
  if (!empresa.data) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-canvas px-(--layout-margin) text-ink">
        <EmptyState
          icon={AlertTriangle}
          title="No pudimos abrir la empresa"
          description="Puede que no tengas acceso o que no haya conexión."
          action={
            <div className="flex flex-wrap justify-center gap-compact">
              <Button variant="outline" onClick={() => void empresa.refetch()}>
                Reintentar
              </Button>
              <Button asChild variant="outline">
                <Link href="/home">
                  <Icon icon={ArrowLeft} size="xs" /> Volver al inicio
                </Link>
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  const { empresa: datos, rol } = empresa.data
  const persona = arranque.data?.persona
  const nombre = persona?.nombre?.trim() ?? ""
  const apellido = persona?.apellido?.trim() ?? ""
  const email = persona?.email ?? user?.email ?? ""
  return (
    <CompanyWorkspace
      company={{ id: datos.id, name: datos.name, logoUrl: datos.logo_url, role: rol }}
      userProfile={{
        firstName: nombre,
        lastName: apellido,
        fullName: [nombre, apellido].filter(Boolean).join(" ") || email.split("@")[0] || "Usuario",
        initials: getUserInitials(nombre, apellido, email) || "U",
        roleLabel: formatCompanyRole(rol),
        email,
        avatarUrl: persona?.avatarUrl ?? null,
      }}
    >
      {children}
    </CompanyWorkspace>
  )
}
