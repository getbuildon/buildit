"use server"

import { createClient } from "@/utils/supabase/server"
import { columnasDeUbicacion, type UbicacionElegida } from "@/lib/projects/ubicacion"
import { loadProjectPlanSurfaceLimit } from "@/lib/company/projectSubscriptionLimits"
import { formatTotalSurfaceFromNumber } from "@/lib/projects/totalSurfaceInput"
import { parseTotalSurfaceM2 } from "@/lib/projects/structureSurfaceLimits"
import { getAuthenticatedUserOrNull, requireAuthenticatedUser } from "@/lib/authHelpers"
import { checkProjectPermission, checkProjectSectionAccess } from "@/lib/project/projectAccess"
import { todasLasFilas } from "@/lib/projects/todasLasFilas"
import { loadTasksWithProgressByUnit, loadUnitTaskAssignmentsByUnit } from "@/lib/projects/loadUnitTaskAssignments"
import { loadLatestProgressEntries } from "@/lib/projects/loadLatestProgressEntries"
import { comprobarVersion, subirVersion } from "@/lib/projects/versionDeObra"
import { revalidateProjectPath } from "@/lib/project/revalidateProjectPath"
import {
  calculateFloorProgressPercent,
  calculateProjectProgressPercent,
  calculateUnitProgressValue,
  countAssignedBlockedTasks,
  countAssignedCompletedTasks,
  getAssignedTaskIdsForUnit,
  isUnitProgressComplete,
  unitHasBlockedTasks,
} from "@/lib/projects/dashboardProgress"
import { buildRubroProgressContext } from "@/lib/projects/buildRubroProgressContext"
import { calcularCurva, type CurvaDeAvance } from "@/lib/projects/curvaDeAvance"
import {
  syncProjectRubros,
  type RubroGroupSaveInput,
} from "@/lib/projects/syncProjectRubros"
import {
  syncProjectStructure,
  type StructureFloorSaveInput,
} from "@/lib/projects/syncProjectStructure"
import { syncUnitTaskAssignments } from "@/lib/projects/syncUnitTaskAssignments"
import { getConfigBasicsFieldErrors } from "@/lib/projects/createProjectBasicValidation"

export type ProjectBasics = {
  /** Solo para getConfigPageData: se pasa a ConfigPageData.configVersion. */
  configVersion?: number
  id: string
  name: string
  location: string
  startDate: string
  endDate: string
  totalSurface: string
  companyId: string | null
  companyName: string | null
  companyLogoUrl: string | null
  /** Imagen de la obra (la que se sube en Nueva obra). */
  coverUrl?: string | null
}

export type UpdateProjectBasicsInput = {
  projectId: string
  name: string
  location: string
  startDate: string
  endDate: string
  totalSurface: string
  /** Ubicación exacta de la dirección elegida; null = escrita a mano; sin el campo = no se tocó. */
  ubicacion?: UbicacionElegida | null
  /** Versión de la que partió quien edita (versionDeObra.ts). */
  version?: number
}

/** Lo que suma cada guardado: la versión nueva, o que chocó con otro guardado (versionDeObra.ts). */
type ConVersion = { version?: number }
type Choque = { versionCambiada?: true }

export type UpdateProjectBasicsResult = ({ ok: true } & ConVersion) | ({ ok: false; error: string } & Choque)

export type SaveProjectStructureResult =
  | ({
      ok: true
      floorIdByDraftId: Record<string, string>
      unitIdByDraftId: Record<string, string>
    } & ConVersion)
  | ({ ok: false; error: string } & Choque)

export type SaveProjectRubrosResult =
  | ({
      ok: true
      groupIdByDraftId: Record<string, string>
      rubroIdByDraftId: Record<string, string>
      taskIdByDraftId: Record<string, string>
    } & ConVersion)
  | ({ ok: false; error: string } & Choque)

export type SetUnitTaskAssignmentsResult =
  | ({ ok: true; inserted: number; deleted: number; unchanged: number; skipped?: boolean } & ConVersion)
  | ({ ok: false; error: string } & Choque)

export type FloorData = {
  id: string
  name: string
  identifier?: string | null
  level: string | null
  sort_order: number
}

export type UnitData = {
  id: string
  floor_id: string
  code: string
  name: string | null
  unit_type: string | null
  unit_category: string | null
  rooms: number | null
  area_m2: number | null
  plan_url: string | null
  render_url: string | null
  sort_order: number
}

export type RubroData = {
  id: string
  name: string
  description: string | null
  tracking_scope: string
  sort_order: number
  weight_percent: number | null
  tasks: TaskData[]
}

export type TaskData = {
  id: string
  name: string
  description: string | null
  sort_order: number
  default_weight: number | null
  subtasks?: Array<{ id: string; name: string; sort_order: number }>
}

export type RubroGroupData = {
  id: string
  name: string
  sort_order: number
  rubros: RubroData[]
}

export type DashboardUnit = {
  id: string
  code: string
  name: string | null
  unit_type: string | null
  room_count: number | null
  progress: number
  hasBlockedTasks: boolean
}

export type DashboardFloor = {
  id: string
  name: string
  identifier: string | null
  progress: number
  units: DashboardUnit[]
}

export type DashboardStats = {
  totalFloors: number
  totalUnits: number
  generalProgress: number
  completedUnits: number
  certifiedTasks: number
  certifiedTasksThisWeek: number
  blockedTasks: number | null
}

/** La curva de avance (planificado contra real, mes a mes); null si la obra no tiene fechas. */
export type DashboardCurve = CurvaDeAvance

export async function getDashboardData(
  projectId: string,
): Promise<{ floors: DashboardFloor[]; stats: DashboardStats; curve: DashboardCurve | null } | null> {
  const id = projectId.trim()
  if (!id) return null

  const user = await getAuthenticatedUserOrNull()
  if (!user) return null

  const access = await checkProjectSectionAccess(id, "")
  if (!access.ok) return null
  const accessContext = access.context

  const supabase = await createClient()

  const [projectResult, floorsResult, unitsResult, assignmentsByUnit, rubrosResult, tasksResult, entries] =
    await Promise.all([
      supabase.from("projects").select("start_date, end_date, estimated_end_date").eq("id", id).maybeSingle(),
      supabase
        .from("project_floors")
        .select("id, name, identifier, sort_order")
        .eq("project_id", id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("project_units")
        .select("id, floor_id, code, name, unit_type, room_count, sort_order")
        .eq("project_id", id)
        .order("sort_order", { ascending: true }),
      loadUnitTaskAssignmentsByUnit(supabase, id),
      supabase.from("rubros").select("id, weight_percent").eq("project_id", id),
      todasLasFilas<{ id: string; rubro_id: string }>(
        (desde, hasta) =>
          supabase.from("rubro_tasks").select("id, rubro_id").eq("project_id", id).order("id").range(desde, hasta),
        "No se pudieron cargar las tareas.",
      ),
      loadLatestProgressEntries(supabase, id),
    ])

  if (
    floorsResult.error ||
    unitsResult.error ||
    rubrosResult.error
  ) {
    return null
  }

  const floors = floorsResult.data ?? []
  const units = unitsResult.data ?? []
  const allTaskIds = tasksResult.map((task) => task.id)
  const rubroProgress = buildRubroProgressContext(
    rubrosResult.data ?? [],
    tasksResult,
  )

  const allowedUnitIdSet =
    accessContext.assignedUnitIds == null
      ? null
      : new Set(accessContext.assignedUnitIds)

  const visibleUnits =
    allowedUnitIdSet == null
      ? units
      : units.filter((unit) => allowedUnitIdSet.has(unit.id))

  const unitIds = visibleUnits.map((unit) => unit.id)

  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)

  const certifiedTasks = countAssignedCompletedTasks(
    assignmentsByUnit,
    allTaskIds,
    unitIds,
    entries,
  )

  const certifiedTasksThisWeek = countAssignedCompletedTasks(
    assignmentsByUnit,
    allTaskIds,
    unitIds,
    entries.filter((entry) => {
      const dateValue = entry.submitted_at ?? entry.created_at
      if (!dateValue) return false
      return new Date(dateValue) >= weekAgo
    }),
  )

  const blockedTasks = countAssignedBlockedTasks(
    assignmentsByUnit,
    allTaskIds,
    unitIds,
    entries,
  )

  const dashboardFloors: DashboardFloor[] = floors
    .map((floor) => {
    const floorUnitsData = visibleUnits
      .filter((unit) => unit.floor_id === floor.id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

    if (floorUnitsData.length === 0) return null

    const floorUnits: DashboardUnit[] = floorUnitsData.map((unit) => {
        const assignedTaskIds = getAssignedTaskIdsForUnit(
          assignmentsByUnit,
          unit.id,
          allTaskIds,
        )
        const progress = calculateUnitProgressValue(
          unit.id,
          allTaskIds,
          assignmentsByUnit,
          entries,
          rubroProgress,
        )
        const hasBlockedTasks = unitHasBlockedTasks(unit.id, assignedTaskIds, entries)

        return {
          id: unit.id,
          code: unit.code,
          name: unit.name,
          unit_type: unit.unit_type,
          room_count: unit.room_count,
          progress,
          hasBlockedTasks,
        }
      })

    const floorProgress = calculateFloorProgressPercent(
      floorUnitsData.map((unit) => unit.id),
      allTaskIds,
      assignmentsByUnit,
      entries,
      rubroProgress,
    )

    return {
      id: floor.id,
      name: floor.name,
      identifier: floor.identifier ?? null,
      progress: floorProgress,
      units: floorUnits,
    }
  })
    .filter((floor): floor is DashboardFloor => floor != null)

  const generalProgress = calculateProjectProgressPercent(
    dashboardFloors.map((floor) => floor.units.map((unit) => unit.id)),
    allTaskIds,
    assignmentsByUnit,
    entries,
    rubroProgress,
  )
  const floorUnitIds = dashboardFloors.map((floor) => floor.units.map((unit) => unit.id))
  // Mismo cálculo que el servidor de datos (src/dominio/curva.ts): cada tarea cuenta desde
  // la fecha de su último avance.
  const curve = projectResult.data
    ? calcularCurva({
        inicio: projectResult.data.start_date,
        fin: projectResult.data.estimated_end_date ?? projectResult.data.end_date,
        ahora: new Date(),
        avanceAl: (corte) =>
          calculateProjectProgressPercent(
            floorUnitIds,
            allTaskIds,
            assignmentsByUnit,
            entries.filter((entry) => {
              const value = entry.submitted_at ?? entry.created_at
              if (!value) return false
              const t = new Date(value).getTime()
              return t > 0 && t <= corte
            }),
            rubroProgress,
          ),
      })
    : null
  const allUnits = dashboardFloors.flatMap((floor) => floor.units)
  const completedUnits = allUnits.filter((unit) => isUnitProgressComplete(unit.progress)).length

  return {
    floors: dashboardFloors,
    stats: {
      totalFloors: dashboardFloors.length,
      totalUnits: allUnits.length,
      generalProgress,
      completedUnits,
      certifiedTasks,
      certifiedTasksThisWeek,
      blockedTasks,
    },
    curve,
  }
}

export type UnitTaskAssignments = {
  byUnit: Record<string, string[]>
}

export type ConfigPageData = {
  project: ProjectBasics
  planSurfaceMaxM2: number | null
  floors: FloorData[]
  units: UnitData[]
  groups: RubroGroupData[]
  assignments: UnitTaskAssignments
  /** Unidad → tareas que ya tienen avance cargado (para avisar antes de quitarlas). */
  conAvance?: Record<string, string[]>
  /** De qué versión parte quien edita: se manda al guardar (lib/projects/versionDeObra.ts). */
  configVersion?: number
}

type ProjectSupabase = Awaited<ReturnType<typeof createClient>>

export async function getUnitTaskAssignments(
  projectId: string,
): Promise<UnitTaskAssignments> {
  const id = projectId.trim()
  if (!id) return { byUnit: {} }

  const user = await getAuthenticatedUserOrNull()
  if (!user) return { byUnit: {} }

  const supabase = await createClient()
  return { byUnit: await loadUnitTaskAssignmentsByUnit(supabase, id) }
}

export async function setUnitTaskAssignments(
  projectId: string,
  assignments: Record<string, string[]>,
  previousAssignments: Record<string, string[]> = {},
  version?: number,
): Promise<SetUnitTaskAssignmentsResult> {
  const id = projectId.trim()
  if (!id) return { ok: false, error: "Proyecto inválido." }

  const permission = await checkProjectPermission(id, "configureProject")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const supabase = await createClient()

  const choque = await comprobarVersion(supabase, id, "config", version)
  if (choque) return choque

  try {
    const stats = await syncUnitTaskAssignments(
      supabase,
      id,
      assignments,
      previousAssignments,
    )

    return { ok: true, ...stats, version: await subirVersion(supabase, id, "config", version) }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al guardar asignaciones."
    return { ok: false, error: message }
  }
}

function normalizeOptional(value: string): string | null {
  return value.trim() || null
}

function formatTotalSurfaceM2(value: number | null | undefined): string {
  return formatTotalSurfaceFromNumber(value)
}

async function fetchProjectBasics(
  supabase: ProjectSupabase,
  id: string,
): Promise<ProjectBasics | null> {
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, location, start_date, end_date, total_surface_m2, cover_url, image_url, company_id, config_version, companies(name, logo_url)")
    .eq("id", id)
    .maybeSingle()

  if (error || !data) return null

  const companyRaw = data.companies as
    | { name: string; logo_url?: string | null }
    | { name: string; logo_url?: string | null }[]
    | null
  const company = companyRaw
    ? Array.isArray(companyRaw)
      ? (companyRaw[0] ?? null)
      : companyRaw
    : null

  return {
    id: data.id,
    name: data.name ?? "",
    location: data.location ?? "",
    startDate: data.start_date ?? "",
    endDate: data.end_date ?? "",
    totalSurface: formatTotalSurfaceM2(data.total_surface_m2),
    companyId: data.company_id ?? null,
    companyName: company?.name ?? null,
    companyLogoUrl: company?.logo_url ?? null,
    coverUrl: data.cover_url ?? data.image_url ?? null,
    configVersion: Number(data.config_version ?? 0),
  }
}

async function fetchProjectFloors(
  supabase: ProjectSupabase,
  id: string,
): Promise<FloorData[]> {
  const { data: floors, error } = await supabase
    .from("project_floors")
    .select("id, name, identifier, level, sort_order")
    .eq("project_id", id)
    .order("sort_order", { ascending: true })

  if (error || !floors) return []
  return floors as FloorData[]
}

async function fetchProjectUnits(
  supabase: ProjectSupabase,
  id: string,
): Promise<UnitData[]> {
  const { data: units, error } = await supabase
    .from("project_units")
    .select("id, floor_id, code, name, unit_type, unit_category, room_count, square_meters, plan_url, render_url, sort_order")
    .eq("project_id", id)
    .order("sort_order", { ascending: true })

  if (error || !units) return []
  return units.map((u: {
    id: string
    floor_id: string
    code: string
    name: string | null
    unit_type: string | null
    unit_category: string | null
    room_count: number | null
    square_meters: number | null
    plan_url: string | null
    render_url: string | null
    sort_order: number
  }) => ({
    id: u.id,
    floor_id: u.floor_id,
    code: u.code,
    name: u.name,
    unit_type: u.unit_type,
    unit_category: u.unit_category,
    rooms: u.room_count,
    area_m2: u.square_meters,
    plan_url: u.plan_url ?? null,
    render_url: u.render_url ?? null,
    sort_order: u.sort_order,
  }))
}

async function fetchProjectRubroGroups(
  supabase: ProjectSupabase,
  id: string,
): Promise<RubroGroupData[]> {
  const { data: groups, error } = await supabase
    .from("rubro_groups")
    .select(
      `
      id, name, sort_order,
      rubros (
        id, name, tracking_scope, sort_order, weight_percent,
        rubro_tasks (id, name, description, sort_order, weight_percent, rubro_subtasks (id, name, sort_order))
      )
    `,
    )
    .eq("project_id", id)
    .order("sort_order", { ascending: true })

  if (error || !groups) return []

  return groups.map((g: {
    id: string
    name: string
    sort_order: number
    rubros: Array<{
      id: string
      name: string
      tracking_scope: string
      sort_order: number
      weight_percent: number | null
      rubro_tasks: Array<{
        id: string
        name: string
        description: string | null
        sort_order: number
        weight_percent: number | null
        rubro_subtasks?: Array<{ id: string; name: string; sort_order: number }> | null
      }> | null
    }> | null
  }) => ({
    id: g.id,
    name: g.name,
    sort_order: g.sort_order,
    rubros: (g.rubros ?? [])
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((r) => ({
        id: r.id,
        name: r.name,
        description: null,
        tracking_scope: r.tracking_scope,
        sort_order: r.sort_order,
        weight_percent: r.weight_percent ?? null,
        tasks: (r.rubro_tasks ?? [])
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
          .map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description ?? null,
            sort_order: t.sort_order,
            default_weight: t.weight_percent ?? null,
            subtasks: (t.rubro_subtasks ?? [])
              .sort((a, b) => a.sort_order - b.sort_order)
              .map(({ id, name, sort_order }) => ({ id, name, sort_order })),
          })),
      })),
  }))
}

export async function getConfigPageData(
  projectId: string,
): Promise<ConfigPageData | null> {
  const id = projectId.trim()
  if (!id) return null

  const user = await getAuthenticatedUserOrNull()
  if (!user) return null

  const access = await checkProjectSectionAccess(id, "configuracion")
  if (!access.ok) return null

  const supabase = await createClient()

  const [project, planLimit, floors, units, groups, byUnit, conAvance] = await Promise.all([
    fetchProjectBasics(supabase, id),
    loadProjectPlanSurfaceLimit(supabase, id)
      .then((limit) => limit?.surfaceMaxM2 ?? null)
      .catch(() => null),
    fetchProjectFloors(supabase, id),
    fetchProjectUnits(supabase, id),
    fetchProjectRubroGroups(supabase, id),
    loadUnitTaskAssignmentsByUnit(supabase, id),
    loadTasksWithProgressByUnit(supabase, id),
  ])

  if (!project) return null

  return {
    project,
    planSurfaceMaxM2: planLimit,
    floors,
    units,
    groups,
    assignments: { byUnit },
    conAvance,
    configVersion: project.configVersion,
  }
}

export async function getProjectBasics(projectId: string): Promise<ProjectBasics | null> {
  const id = projectId.trim()
  if (!id) return null

  const user = await getAuthenticatedUserOrNull()
  if (!user) return null

  const supabase = await createClient()
  return fetchProjectBasics(supabase, id)
}

export async function updateProjectBasics(
  input: UpdateProjectBasicsInput,
): Promise<UpdateProjectBasicsResult> {
  const id = input.projectId.trim()
  if (!id) {
    return { ok: false, error: "Proyecto inválido." }
  }

  const name = input.name.trim()
  if (!name) {
    return { ok: false, error: "El nombre del proyecto es obligatorio." }
  }

  const basicsErrors = getConfigBasicsFieldErrors({
    name,
    location: input.location,
    totalSurface: input.totalSurface,
    startDate: input.startDate,
    endDate: input.endDate,
  })
  const firstBasicsError =
    basicsErrors.projectName ??
    basicsErrors.location ??
    basicsErrors.totalSurface ??
    basicsErrors.startDate ??
    basicsErrors.endDate
  if (firstBasicsError) {
    return { ok: false, error: firstBasicsError }
  }

  const permission = await checkProjectPermission(id, "configureProject")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const supabase = await createClient()

  const choque = await comprobarVersion(supabase, id, "config", input.version)
  if (choque) return choque

  const { error } = await supabase
    .from("projects")
    .update({
      name,
      location: normalizeOptional(input.location),
      ...columnasDeUbicacion(input.ubicacion),
      start_date: normalizeOptional(input.startDate),
      end_date: normalizeOptional(input.endDate),
      total_surface_m2: parseTotalSurfaceM2(input.totalSurface),
    })
    .eq("id", id)

  if (error) {
    return { ok: false, error: error.message }
  }

  revalidateProjectPath(id, "configuracion")
  return { ok: true, version: await subirVersion(supabase, id, "config", input.version) }
}

export async function getProjectStructure(projectId: string): Promise<FloorData[]> {
  const id = projectId.trim()
  if (!id) return []

  const supabase = await createClient()
  return fetchProjectFloors(supabase, id)
}

export async function getProjectUnits(projectId: string): Promise<UnitData[]> {
  const id = projectId.trim()
  if (!id) return []

  const supabase = await createClient()
  return fetchProjectUnits(supabase, id)
}

export async function getProjectRubroGroups(projectId: string): Promise<RubroGroupData[]> {
  const id = projectId.trim()
  if (!id) return []

  const supabase = await createClient()
  return fetchProjectRubroGroups(supabase, id)
}

export async function saveProjectStructure(
  projectId: string,
  floors: StructureFloorSaveInput[],
  version?: number,
): Promise<SaveProjectStructureResult> {
  const id = projectId.trim()
  if (!id) return { ok: false, error: "Proyecto inválido." }

  const permission = await checkProjectPermission(id, "configureProject")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const supabase = await createClient()

  const choque = await comprobarVersion(supabase, id, "config", version)
  if (choque) return choque

  const result = await syncProjectStructure(supabase, id, floors)
  if (!result.ok) return result

  revalidateProjectPath(id, "configuracion")
  return {
    ok: true,
    floorIdByDraftId: result.floorIdByDraftId,
    unitIdByDraftId: result.unitIdByDraftId,
    version: await subirVersion(supabase, id, "config", version),
  }
}

export async function saveProjectRubros(
  projectId: string,
  groups: RubroGroupSaveInput[],
  version?: number,
): Promise<SaveProjectRubrosResult> {
  const id = projectId.trim()
  if (!id) return { ok: false, error: "Proyecto inválido." }

  const permission = await checkProjectPermission(id, "configureProject")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const supabase = await createClient()

  const choque = await comprobarVersion(supabase, id, "config", version)
  if (choque) return choque

  const result = await syncProjectRubros(supabase, id, groups)
  if (!result.ok) return result

  revalidateProjectPath(id, "configuracion")
  return {
    ok: true,
    groupIdByDraftId: result.groupIdByDraftId,
    rubroIdByDraftId: result.rubroIdByDraftId,
    taskIdByDraftId: result.taskIdByDraftId,
    version: await subirVersion(supabase, id, "config", version),
  }
}
