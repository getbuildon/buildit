"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { HardHat, Plus } from "lucide-react"

import { getFichaDeUsuario } from "@/app/backoffice/fichas"
import { AccionesDeUsuario } from "@/app/backoffice/usuarios/AccionesDeUsuario"
import { nombreDeUsuario } from "@/app/backoffice/usuarios/nombreDeUsuario"
import { DatoDeFicha, EncabezadoDeFicha, EstadoDeFicha } from "@/components/backoffice-shell/Ficha"
import { InvitacionesPendientes } from "@/components/backoffice-shell/InvitacionesPendientes"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { VincularUsuario } from "@/app/backoffice/usuarios/VincularUsuario"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Card, CardBody, CardHeader } from "@/library/molecules/card/Card"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { DataTable } from "@/library/organisms/data-table/DataTable"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

export function FichaDeUsuario({ id }: { id: string }) {
  const [vinculando, setVinculando] = useState(false)
  const query = useQuery({ queryKey: [...backofficeQueryKeys.all, "ficha-usuario", id], queryFn: () => getFichaDeUsuario(id) })
  return (
    <EstadoDeFicha tipo="usuarios" query={query}>
      {({ usuario, obras, invitaciones }) => (
        <div className="flex flex-col gap-block">
          <EncabezadoDeFicha
            tipo="usuarios"
            title={nombreDeUsuario(usuario)}
            description={usuario.email}
            meta={usuario.isActive ? <Badge tone="ok">Cuenta confirmada</Badge> : <Badge tone="caution">Sin confirmar</Badge>}
            actions={
              <>
                <Button variant="outline" onClick={() => setVinculando(true)}>
                  <Icon icon={Plus} /> Sumar a empresa u obras
                </Button>
                <AccionesDeUsuario usuario={usuario} volverAlBorrar />
              </>
            }
          />
          <div className="grid gap-block lg:grid-cols-2">
            <Card>
              <CardHeader as="h2" title="Datos" />
              <CardBody>
                <dl className="grid gap-group sm:grid-cols-2">
                  <DatoDeFicha nombre="Correo electrónico">{usuario.email}</DatoDeFicha>
                  <DatoDeFicha nombre="Teléfono">{usuario.phone || "—"}</DatoDeFicha>
                  <DatoDeFicha nombre="Alta">{formatArgentinaTableDate(usuario.createdAt)}</DatoDeFicha>
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader as="h2" title="Empresas" description="De las que es parte, con su rol" />
              <CardBody>
                {usuario.memberships.length > 0 ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {usuario.memberships.map((m) => (
                      <li key={m.companyId} className="flex items-center justify-between gap-snug py-compact">
                        <LinkAFicha tipo="empresas" id={m.companyId}>
                          {m.companyName}
                        </LinkAFicha>
                        <span className="text-meta text-ink-muted">{m.role}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-body text-ink-muted">No es parte de ninguna empresa.</p>
                )}
              </CardBody>
            </Card>
          </div>
          <section aria-labelledby="obras-del-usuario" className="flex flex-col gap-snug">
            <h2 id="obras-del-usuario" className="text-heading">
              Obras <span className="text-ink-muted">{obras.length}</span>
            </h2>
            <DataTable
              caption="Obras de la persona"
              rows={obras}
              getRowId={(o) => o.id}
              defaultSort={{ key: "obra", direction: "asc" }}
              empty={<EmptyState icon={HardHat} size="compact" title="No tiene acceso a ninguna obra" />}
              columns={[
                {
                  key: "obra",
                  header: "Obra",
                  sortValue: (o) => o.nombre,
                  cell: (o) => (
                    <LinkAFicha tipo="proyectos" id={o.id}>
                      {o.nombre}
                    </LinkAFicha>
                  ),
                },
                {
                  key: "empresa",
                  header: "Empresa",
                  sortValue: (o) => o.empresa?.nombre,
                  cell: (o) =>
                    o.empresa ? (
                      <LinkAFicha tipo="empresas" id={o.empresa.id} className="text-body">
                        {o.empresa.nombre}
                      </LinkAFicha>
                    ) : (
                      "—"
                    ),
                  hideBelow: "sm",
                },
                { key: "acceso", header: "Cómo accede", sortValue: (o) => o.vinculos.join(), cell: (o) => o.vinculos.join(" · ") },
              ]}
            />
          </section>
          <InvitacionesPendientes invitaciones={invitaciones} mostrar="obra" />
          {vinculando ? <VincularUsuario usuario={usuario} onClose={() => setVinculando(false)} /> : null}
        </div>
      )}
    </EstadoDeFicha>
  )
}
