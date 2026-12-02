"use client"

import type { ConfigPageData } from "@/app/project/[projectId]/configuracion/actions"
import {
  createProjectFromDraft,
  getCompanyProjectMembers,
  loadProjectDraft,
  saveProjectDraft,
  type CreateProjectResult,
  type LoadProjectDraftResult,
  type SaveProjectDraftResult,
} from "@/app/projects/new/actions"
import { comoResultado } from "@/lib/api/conCopia"
import { reenviarInvitacionDelEquipo } from "@/lib/api/equipo"
import { apiDisponible, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"
import type { Arranque } from "@/lib/api/tipos"
import { getUserCompanies } from "@/lib/company/getCompanies"
import {
  armarBorradorDeObra,
  equipoDesdeInvitaciones,
  type FilaDeInvitacionPendiente,
  type ProjectBasicsRow,
} from "@/lib/projects/armarBorradorDeObra"
import type { AvailableTeamMember, CreateProjectDraft } from "@/lib/projects/createProjectDraft"
import { getProjectPlanSurfaceLimit } from "@/lib/projects/getProjectPlanSurfaceLimit"
import { mergeProjectSetupDraft } from "@/lib/projects/mergeProjectSetupDraft"
import { serializeSetupDraft, type StoredProjectSetupDraft } from "@/lib/projects/storedProjectSetupDraft"

/**
 * Crear obra: con el servidor de datos o, sin él, las server actions de siempre
 * (app/projects/new/actions.ts). `nuevoId` es el id que tendrá una obra nueva: si se corta la
 * señal y se repite el pedido, el servidor no la duplica.
 */

/** Sin los archivos elegidos (se suben aparte): solo lo que viaja como texto. */
function paraEnviar(draft: CreateProjectDraft): CreateProjectDraft {
  return serializeSetupDraft({ draft, phase: "wizard", activeStepId: "basic" }).draft
}

export async function guardarBorrador(
  input: Parameters<typeof saveProjectDraft>[0] & { nuevoId: string },
): Promise<SaveProjectDraftResult> {
  const { nuevoId, ...datos } = input
  if (!apiDisponible()) return saveProjectDraft(datos)
  const stored = serializeSetupDraft(datos)
  try {
    return await enviarALaApi("/borradores", { draft: stored.draft, stored, projectId: datos.projectId ?? null, nuevoId })
  } catch (error) {
    return comoResultado(error)
  }
}

type BorradorApi = Pick<ConfigPageData, "floors" | "units" | "groups" | "assignments"> & {
  obra: ProjectBasicsRow & { id: string; setup_draft: StoredProjectSetupDraft | null; cover_url: string | null }
  invitaciones: FilaDeInvitacionPendiente[]
}

export async function leerBorrador(projectId: string): Promise<LoadProjectDraftResult> {
  if (!apiDisponible()) return loadProjectDraft(projectId)
  try {
    const { obra, floors, units, groups, assignments, invitaciones } = await pedirALaApi<BorradorApi>(
      `/borradores/${encodeURIComponent(projectId)}`,
    )
    const { draft, ...hay } = armarBorradorDeObra(
      obra,
      { floors, units, groups, assignmentsByUnit: assignments.byUnit },
      equipoDesdeInvitaciones(invitaciones),
    )
    const combinado = mergeProjectSetupDraft({ setupDraft: obra.setup_draft, dbDraft: draft, ...hay })
    return { ok: true, projectId: obra.id, ...combinado, coverUrl: obra.cover_url }
  } catch (error) {
    return comoResultado(error)
  }
}

export async function crearObra(
  draft: CreateProjectDraft,
  projectId: string | null,
  nuevoId: string,
): Promise<CreateProjectResult> {
  if (!apiDisponible()) return createProjectFromDraft(draft, projectId)
  try {
    const { invitaciones, ...creada } = await enviarALaApi<Extract<CreateProjectResult, { ok: true }> & { invitaciones: string[] }>(
      "/obras",
      { draft: paraEnviar(draft), projectId, nuevoId },
    )
    // Los mails salen aparte, uno por invitación. Si alguno falla la obra ya está creada y la
    // invitación queda pendiente: se reenvía desde Equipo.
    await Promise.allSettled(
      invitaciones.map(async (id) => {
        const envio = await reenviarInvitacionDelEquipo(id, creada.projectId)
        if (!envio.ok) console.error("No se pudo enviar la invitación de la obra", id, envio.error)
      }),
    )
    return creada
  } catch (error) {
    return comoResultado(error)
  }
}

export async function superficieDelPlan(projectId: string): Promise<number | null> {
  if (!apiDisponible()) return getProjectPlanSurfaceLimit(projectId)
  try {
    return (await pedirALaApi<{ maxM2: number | null }>(`/borradores/${encodeURIComponent(projectId)}/superficie`)).maxM2
  } catch {
    return null
  }
}

export async function personasDeLaEmpresa(companyId: string): Promise<AvailableTeamMember[]> {
  if (!apiDisponible()) return getCompanyProjectMembers(companyId)
  try {
    return (await pedirALaApi<{ members: AvailableTeamMember[] }>(`/empresas/${encodeURIComponent(companyId)}/personas`)).members
  } catch {
    // Solo son sugerencias: sin ellas se puede cargar el equipo a mano.
    return []
  }
}

export async function misEmpresas(): Promise<{ id: string; name: string }[]> {
  if (!apiDisponible()) return getUserCompanies()
  try {
    return (await pedirALaApi<Arranque>("/arranque")).empresas.map((e) => ({ id: e.id, name: e.nombre }))
  } catch {
    return []
  }
}
