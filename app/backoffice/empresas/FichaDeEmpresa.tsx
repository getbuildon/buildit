"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { HardHat, Pencil } from "lucide-react"

import { DialogoDeEmpresa } from "@/app/backoffice/empresas/DialogoDeEmpresa"
import { PersonasDeEmpresa } from "@/app/backoffice/empresas/PersonasDeEmpresa"
import { getFichaDeEmpresa } from "@/app/backoffice/fichas"
import { EstadoDeObra } from "@/app/backoffice/proyectos/EstadoDeObra"
import { DatoDeFicha, EncabezadoDeFicha, EstadoDeFicha } from "@/components/backoffice-shell/Ficha"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Card, CardBody, CardHeader } from "@/library/molecules/card/Card"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { DataTable } from "@/library/organisms/data-table/DataTable"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

export function FichaDeEmpresa({ id }: { id: string }) {
  const [editando, setEditando] = useState(false)
  const query = useQuery({ queryKey: [...backofficeQueryKeys.all, "ficha-empresa", id], queryFn: () => getFichaDeEmpresa(id) })
  return (
    <EstadoDeFicha tipo="empresas" query={query}>
      {({ empresa, obras, hayMas }) => (
        <div className="flex flex-col gap-block">
          <EncabezadoDeFicha
            tipo="empresas"
            title={empresa.name}
            description={empresa.legalName ?? undefined}
            actions={
              <Button variant="outline" onClick={() => setEditando(true)}>
                <Icon icon={Pencil} /> Editar datos
              </Button>
            }
          />
          <div className="grid gap-block lg:grid-cols-[minmax(0,1fr)_26rem]">
            <div className="flex min-w-0 flex-col gap-block">
              <Card>
                <CardHeader as="h2" title="Datos" />
                <CardBody>
                  <dl className="grid gap-group sm:grid-cols-3">
                    <DatoDeFicha nombre="Razón social">{empresa.legalName ?? "—"}</DatoDeFicha>
                    <DatoDeFicha nombre="CUIT o identificación fiscal">{empresa.taxId ?? "—"}</DatoDeFicha>
                    <DatoDeFicha nombre="País">{empresa.country ?? "—"}</DatoDeFicha>
                    <DatoDeFicha nombre="Alta">{formatArgentinaTableDate(empresa.createdAt)}</DatoDeFicha>
                    <DatoDeFicha nombre="Por mes (activas y al día)">
                      {formatDashboardUsd(obras.filter((o) => o.subscriptionStatus === "active").reduce((t, o) => t + (o.amountUsd ?? 0), 0))}
                    </DatoDeFicha>
                    <DatoDeFicha nombre="Deuda vencida" peligro={empresa.debtUsd > 0}>
                      {empresa.debtUsd > 0 ? formatDashboardUsd(empresa.debtUsd) : "—"}
                    </DatoDeFicha>
                  </dl>
                </CardBody>
              </Card>
              <section aria-labelledby="obras-de-la-empresa" className="flex flex-col gap-snug">
                <h2 id="obras-de-la-empresa" className="text-heading">
                  Obras <span className="text-ink-muted">{empresa.projectCount}</span>
                </h2>
                <DataTable
                  caption="Obras de la empresa"
                  rows={obras}
                  getRowId={(o) => o.id}
                  empty={<EmptyState icon={HardHat} size="compact" title="Todavía no tiene obras" />}
                  columns={[
                    {
                      key: "obra",
                      header: "Obra",
                      sortValue: (o) => o.name,
                      cell: (o) => (
                        <LinkAFicha tipo="proyectos" id={o.id}>
                          {o.name}
                        </LinkAFicha>
                      ),
                    },
                    { key: "plan", header: "Plan", sortValue: (o) => o.planLabel ?? o.planName, cell: (o) => o.planLabel ?? o.planName ?? "Sin plan", hideBelow: "md" },
                    { key: "estado", header: "Estado", sortValue: (o) => o.subscriptionStatus, cell: (o) => <EstadoDeObra estado={o.subscriptionStatus} /> },
                    {
                      key: "deuda",
                      header: "Deuda",
                      align: "end",
                      sortValue: (o) => o.debtUsd,
                      cell: (o) => (o.debtUsd > 0 ? <span className="font-semibold text-fn-danger">{formatDashboardUsd(o.debtUsd)}</span> : "—"),
                    },
                  ]}
                />
                {hayMas > 0 ? <p className="text-meta text-ink-muted">Y {hayMas} obras más: buscalas por empresa en Obras y suscripciones.</p> : null}
              </section>
            </div>
            <Card className="self-start">
              <CardHeader as="h2" title="Personas" />
              <CardBody>
                <PersonasDeEmpresa empresa={empresa} />
              </CardBody>
            </Card>
          </div>
          {editando ? <DialogoDeEmpresa empresa={empresa} onClose={() => setEditando(false)} /> : null}
        </div>
      )}
    </EstadoDeFicha>
  )
}
