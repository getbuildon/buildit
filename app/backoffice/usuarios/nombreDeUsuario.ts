import { displayNameFromEmail } from "@/lib/projects/mockProjects"

export function nombreDeUsuario(u: { firstName: string; lastName: string; email: string }) {
  return [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || displayNameFromEmail(u.email)
}
