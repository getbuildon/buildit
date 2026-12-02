import { notFound } from "next/navigation"
import type { ReactNode } from "react"
import { getProfileData } from "@/app/project/[projectId]/perfil/actions"
import { CompanyWorkspace } from "@/components/company-shell/CompanyWorkspace"
import { EmpresaEnElNavegador } from "@/components/empresa/EmpresaEnElNavegador"
import { getCompanyById } from "@/lib/company/getCompanies"
import { formatCompanyRole } from "@/lib/company/formatCompanyRole"
import { toSidebarUserProfile } from "@/lib/profile/sidebarUserProfile"

type CompanyLayoutProps = {
  children: ReactNode
  params: Promise<{ companyId: string }>
}

/** Con servidor de datos (test): el marco se arma en el navegador, sin consultas acá. */
const conServidorDeDatos = Boolean(process.env.NEXT_PUBLIC_API_URL?.trim())

export default async function CompanyLayout({ children, params }: CompanyLayoutProps) {
  if (conServidorDeDatos) return <EmpresaEnElNavegador>{children}</EmpresaEnElNavegador>

  const { companyId } = await params
  const company = await getCompanyById(companyId)

  if (!company) {
    notFound()
  }

  const profileData = await getProfileData()
  const userProfile = toSidebarUserProfile(profileData)
  userProfile.roleLabel = formatCompanyRole(company.role)

  return (
    <CompanyWorkspace company={company} userProfile={userProfile}>
      {children}
    </CompanyWorkspace>
  )
}
