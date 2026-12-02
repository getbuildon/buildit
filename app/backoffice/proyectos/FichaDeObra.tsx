"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Pencil, Users } from "lucide-react"

import { Facturacion } from "@/app/backoffice/clientes/Facturacion"
import { getFichaDeObra } from "@/app/backoffice/fichas"
import { AccionesDeObra } from "@/app/backoffice/proyectos/AccionesDeObra"
import { estadoDeLaObra } from "@/app/backoffice/proyectos/DatosDeObra"
import { DialogoDeObra } from "@/app/backoffice/proyectos/DialogoDeObra"
import { EstadoDeObra } from "@/app/backoffice/proyectos/EstadoDeObra"
import { SuscripcionDeObra } from "@/app/backoffice/proyectos/SuscripcionDeObra"
import { DatoDeFicha, EncabezadoDeFicha, EstadoDeFicha } from "@/components/backoffice-shell/Ficha"
import { InvitacionesPendientes } from "@/components/backoffice-shell/InvitacionesPendientes"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Card, CardBody, CardHeader } from "@/library/molecules/card/Card"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/library/molecules/tabs/Tabs"
import { DataTable } from "@/library/organisms/data-table/DataTable"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

export function FichaDeObra({ id }: { id: string }) {
  const [editando, setEditando] = useState(false)
  const query = useQuery({ queryKey: [...backofficeQueryKeys.all, "ficha-obra", id], queryFn: () => getFichaDeObra(id) })
  return (
    <EstadoDeFicha tipo="proyectos" query={query}>
      {({ obra, personas, invitaciones }) => (
        <div className="flex flex-col gap-block">
          <EncabezadoDeFicha
            tipo="proyectos"
            title={obra.name}
            description={obra.location ?? undefined}
            meta={<EstadoDeObra estado={obra.subscriptionStatus} />}
            actions={
              <>
                <Button variant="outline" onClick={() => setEditando(true)}>
                  <Icon icon={Pencil} /> Editar datos
                </Button>
                <AccionesDeObra obra={obra} volverAlBorrar />
              </>
            }
          />
          <Card>
            <CardHeader as="h2" title="Datos" />
            <CardBody>
              <dl className="grid grid-cols-2 gap-group lg:grid-cols-4">
                <DatoDeFicha nombre="Empresa">
                  {obra.company ? (
                    <LinkAFicha tipo="empresas" id={obra.company.id} className="text-body">
                      {obra.company.name}
                    </LinkAFicha>
                  ) : (
                    "—"
                  )}
                </DatoDeFicha>
                <DatoDeFicha nombre="Estado de la obra">{estadoDeLaObra(obra.status)}</DatoDeFicha>
                <DatoDeFicha nombre="Superficie">
                  {obra.totalSurfaceM2 == null ? "—" : `${new Intl.NumberFormat("es-AR").format(obra.totalSurfaceM2)} m²`}
                </DatoDeFicha>
                <DatoDeFicha nombre="Alta">{formatArgentinaTableDate(obra.createdAt)}</DatoDeFicha>
                <DatoDeFicha nombre="Plan">{obra.planLabel ?? obra.planName ?? "Sin plan"}</DatoDeFicha>
                <DatoDeFicha nombre="Por mes">{obra.amountUsd ? formatDashboardUsd(obra.amountUsd) : "—"}</DatoDeFicha>
                <DatoDeFicha nombre="Deuda vencida" peligro={obra.debtUsd > 0}>
                  {obra.debtUsd > 0 ? formatDashboardUsd(obra.debtUsd) : "—"}
                </DatoDeFicha>
                <DatoDeFicha nombre="Último pago">{obra.lastPayment ? formatArgentinaTableDate(obra.lastPayment.at) : "—"}</DatoDeFicha>
              </dl>
            </CardBody>
          </Card>
          <Tabs defaultValue="suscripcion">
            <TabsList aria-label="Detalle de la obra">
              <TabsTrigger value="suscripcion">Suscripción</TabsTrigger>
              <TabsTrigger value="facturacion">Facturación</TabsTrigger>
              <TabsTrigger value="personas">Personas ({personas.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="suscripcion" className="max-w-reading pt-group">
              <SuscripcionDeObra obraId={obra.id} />
            </TabsContent>
            <TabsContent value="facturacion" className="max-w-reading pt-group">
              <Facturacion obra={obra} />
            </TabsContent>
            <TabsContent value="personas" className="flex flex-col gap-block pt-group">
              <InvitacionesPendientes invitaciones={invitaciones} mostrar="persona" />
              <DataTable
                caption="Personas de la obra"
                rows={personas}
                getRowId={(p) => p.userId}
                defaultSort={{ key: "persona", direction: "asc" }}
                empty={<EmptyState icon={Users} size="compact" title="Todavía no hay personas en la obra" />}
                columns={[
                  {
                    key: "persona",
                    header: "Persona",
                    sortValue: (p) => p.nombre,
                    cell: (p) => (
                      <span className="flex items-center gap-compact">
                        <Avatar name={p.nombre} src={p.avatarUrl} size="sm" />
                        <span className="flex min-w-0 flex-col">
                          <LinkAFicha tipo="usuarios" id={p.userId}>
                            {p.nombre}
                          </LinkAFicha>
                          <span className="text-meta break-all text-ink-muted">{p.email}</span>
                        </span>
                      </span>
                    ),
                  },
                  { key: "rol", header: "En la obra", sortValue: (p) => p.detalle, cell: (p) => p.detalle },
                ]}
              />
            </TabsContent>
          </Tabs>
          {editando ? <DialogoDeObra obra={obra} onClose={() => setEditando(false)} /> : null}
        </div>
      )}
    </EstadoDeFicha>
  )
}
