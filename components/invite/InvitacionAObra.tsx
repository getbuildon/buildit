import type { InvitationSetupData } from "@/app/invite/setup/actions"

/** Quién invita, a qué obra y con qué rol. `paso`: qué tiene que hacer la persona. */
export function InvitacionAObra({ data, paso }: { data: InvitationSetupData; paso: string }) {
  const dato = (texto: string) => <strong className="font-medium text-ink">{texto}</strong>
  return (
    <>
      {dato(data.inviterName)} te invitó a colaborar en {dato(data.projectName)}
      {data.organizationName ? <> de {dato(data.organizationName)}</> : null} como {dato(data.userTypeLabel)}, con el rol de{" "}
      {dato(data.roleLabel)}.<span className="mt-compact block">{paso}</span>
    </>
  )
}
