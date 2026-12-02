import { USER_TYPE_ROLES, type ProjectTeamRole } from "@/lib/projects/createProjectDraft"
import type { CompanyRole } from "@/lib/company/formatCompanyRole"

/** Los tipos que se pueden dar desde el backoffice. Cliente no: necesita unidades y se invita desde la obra. */
export const TIPOS_PARA_VINCULAR = ["Admin", "Supervisor", "Operador", "Owner"] as const
export type TipoParaVincular = (typeof TIPOS_PARA_VINCULAR)[number]

/** Qué se le da a una persona: un rol en una empresa y/o un lugar en el equipo de algunas obras. */
export type Vinculos = {
  empresa: { id: string; rol: CompanyRole } | null
  obras: { ids: string[]; tipo: TipoParaVincular; rol: ProjectTeamRole } | null
}

/** Dueño y Admin ya entran a todas las obras de la empresa. */
export const entraATodas = (rol: CompanyRole) => rol === "owner" || rol === "admin"

export function rolesDeTipo(tipo: TipoParaVincular): readonly ProjectTeamRole[] {
  return USER_TYPE_ROLES[tipo]
}
