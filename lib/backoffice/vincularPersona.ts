import { assignCompanyOwner } from "@/lib/backoffice/duenoDeEmpresa"
import { rolesDeTipo, TIPOS_PARA_VINCULAR, type Vinculos } from "@/lib/backoffice/vinculos"
import { COMPANY_ROLES } from "@/lib/company/formatCompanyRole"
import { validateProjectSeatAllocation } from "@/lib/company/projectSubscriptionLimits"
import { loadProjectCatalogIds } from "@/lib/projects/projectCatalogServer"
import { fichaFromProfileRow, loadFichaSnapshotsFromProfiles } from "@/lib/projects/projectMemberFicha"
import type { createAdminClient } from "@/utils/supabase/admin"

type Admin = ReturnType<typeof createAdminClient>
type Resultado = { ok: true } | { ok: false; error: string }
const falla = (error: string): Resultado => ({ ok: false, error })

/**
 * Revisa que se pueda dar lo pedido, sin escribir nada: se llama antes de crear la cuenta, para
 * no mandar el correo y fallar después. `userId` null: la cuenta todavía no existe.
 */
export async function revisarVinculos(admin: Admin, userId: string | null, v: Vinculos): Promise<Resultado> {
  if (v.empresa) {
    if (!(COMPANY_ROLES as readonly string[]).includes(v.empresa.rol)) return falla("El rol en la empresa no es válido.")
    const { data, error } = await admin.from("companies").select("id").eq("id", v.empresa.id).maybeSingle()
    if (error) return falla(error.message)
    if (!data) return falla("No encontramos esa empresa.")

    if (userId) {
      const { data: miembro, error: e } = await admin
        .from("company_members")
        .select("role, status")
        .eq("company_id", v.empresa.id)
        .eq("user_id", userId)
        .maybeSingle()
      if (e) return falla(e.message)
      if (miembro?.status === "active" && miembro.role === "owner" && v.empresa.rol !== "owner") {
        return falla("La empresa debe tener al menos un owner.")
      }
      if (v.empresa.rol === "owner") {
        const { data: otra, error: e2 } = await admin
          .from("company_members")
          .select("company_id")
          .eq("user_id", userId)
          .eq("role", "owner")
          .eq("status", "active")
          .neq("company_id", v.empresa.id)
          .limit(1)
        if (e2) return falla(e2.message)
        if (otra && otra.length > 0) return falla("Este usuario ya es owner de otra empresa.")
      }
    }
  }

  if (v.obras && v.obras.ids.length > 0) {
    const { ids, tipo, rol } = v.obras
    if (ids.length > 100) return falla("Elegí hasta 100 obras por vez.")
    if (!(TIPOS_PARA_VINCULAR as readonly string[]).includes(tipo) || !rolesDeTipo(tipo).includes(rol)) {
      return falla("El rol en la obra no es válido.")
    }
    const { data: obras, error } = await admin.from("projects").select("id, name, company_id").in("id", ids)
    if (error) return falla(error.message)
    if ((obras ?? []).length !== new Set(ids).size) return falla("Alguna de las obras ya no existe.")
    if (v.empresa && obras!.some((o) => o.company_id !== v.empresa!.id)) return falla("Las obras tienen que ser de la empresa elegida.")

    const yaEsta = new Set<string>()
    if (userId) {
      const { data: miembros, error: e } = await admin
        .from("project_members")
        .select("project_id")
        .eq("user_id", userId)
        .eq("is_active", true)
        .in("project_id", ids)
      if (e) return falla(e.message)
      for (const m of miembros ?? []) yaEsta.add(m.project_id as string)
      // Cliente de una obra: pasarlo al equipo le cambia el acceso; se hace desde la obra.
      const { data: cliente, error: e2 } = await admin
        .from("unit_clients")
        .select("unit:project_units!inner ( project_id )")
        .eq("user_id", userId)
        .eq("status", "active")
        .in("unit.project_id", ids)
        .limit(1)
      if (e2) return falla(e2.message)
      if (cliente && cliente.length > 0) return falla("La persona ya es cliente de una de esas obras. Cambiale el acceso desde la obra.")
    }
    const repetida = obras!.find((o) => yaEsta.has(o.id))
    if (repetida) return falla(`La persona ya está en el equipo de ${repetida.name}.`)

    for (const obra of obras!) {
      const lugares = await validateProjectSeatAllocation(admin, obra.id, [tipo])
      if (!lugares.ok) return falla(`${obra.name}: ${lugares.error}`)
    }
  }
  return { ok: true }
}

/** Da lo pedido. Primero `revisarVinculos`. */
export async function aplicarVinculos(admin: Admin, userId: string, v: Vinculos): Promise<Resultado> {
  if (v.empresa) {
    if (v.empresa.rol === "owner") {
      const r = await assignCompanyOwner(admin, v.empresa.id, userId)
      if (!r.ok) return r
    } else {
      const { error } = await admin
        .from("company_members")
        .upsert(
          { company_id: v.empresa.id, user_id: userId, role: v.empresa.rol, status: "active", disabled_at: null },
          { onConflict: "company_id,user_id" },
        )
      if (error) return falla(error.message)
    }
  }

  if (v.obras && v.obras.ids.length > 0) {
    const { ids, tipo, rol } = v.obras
    const [catalogo, fichas] = await Promise.all([loadProjectCatalogIds(admin), loadFichaSnapshotsFromProfiles(admin, [userId])])
    const { error } = await admin.from("project_members").upsert(
      [...new Set(ids)].map((project_id) => ({
        project_id,
        user_id: userId,
        role_id: catalogo.roleIds[rol],
        user_type_id: catalogo.userTypeIds[tipo],
        is_active: true,
        ...(fichas.get(userId) ?? fichaFromProfileRow(null)),
      })),
      { onConflict: "project_id,user_id" },
    )
    if (error) return falla(error.message)
  }
  return { ok: true }
}
