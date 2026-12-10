"use client"

import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { HardHat, Plus } from "lucide-react"

import { PanelDeCobranza } from "@/app/backoffice/clientes/PanelDeCobranza"
import { AccionesDeObra } from "@/app/backoffice/proyectos/AccionesDeObra"
import type { BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { leerObrasDelBackoffice } from "@/lib/api/backoffice"
import { EstadoDeObra } from "@/app/backoffice/proyectos/EstadoDeObra"
import { NuevaObra } from "@/app/backoffice/proyectos/NuevaObra"
import { conCantidad } from "@/components/backoffice-shell/conCantidad"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Paginacion } from "@/components/backoffice-shell/Paginacion"
import { useListaEnLaDireccion } from "@/components/backoffice-shell/useListaEnLaDireccion"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { ListToolbar } from "@/library/organisms/list-toolbar/ListToolbar"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"
import { escribirOrden, leerOrden, ordenable, ORDENES_DE_OBRAS } from "@/lib/backoffice/ordenDeLista"
import { formatBillingIntervalLabel } from "@/lib/backoffice/projectSubscriptionForm"
import { BACKOFFICE_PLAN_FILTER_GROUPS, BACKOFFICE_PROJECT_STATUS_FILTER_OPTIONS } from "@/lib/backoffice/proyectosFilters"
import {
  BACKOFFICE_PROYECTOS_PAGE_SIZE,
  parseBackofficeProyectosPlanSlugFilters,
  parseBackofficeProyectosStatusFilters,
} from "@/lib/backoffice/proyectosQuery"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

/** Obras y suscripciones: cada obra con su plan, su estado de pago y su facturación (Propuesta del catálogo). */

const TODOS = "todos"

export function Obras() {
  const lista = useListaEnLaDireccion()
  const [nueva, setNueva] = useState(false)
  const [facturacion, setFacturacion] = useState<BackofficeProjectRow | null>(null)

  const planes = parseBackofficeProyectosPlanSlugFilters(lista.params.get("planSlug") ?? undefined)
  const estados = parseBackofficeProyectosStatusFilters(lista.params.get("status") ?? undefined)
  const orden = leerOrden(lista.params.get("orden"), ORDENES_DE_OBRAS)

  const query = useQuery({
    queryKey: [...backofficeQueryKeys.proyectos({ page: lista.pagina, search: lista.q, planSlugs: planes, statuses: estados }), orden ?? null],
    queryFn: () =>
      leerObrasDelBackoffice({
        page: lista.pagina,
        pageSize: BACKOFFICE_PROYECTOS_PAGE_SIZE,
        search: lista.q,
        planSlugs: planes,
        statuses: estados,
        orden,
      }),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    placeholderData: keepPreviousData,
  })
  const datos = query.data

  // Un tipo entero («Compacto») o una superficie puntual.
  const grupo = BACKOFFICE_PLAN_FILTER_GROUPS.find(
    (g) => g.tiers.length === planes.length && g.tiers.every((t) => planes.includes(t.slug)),
  )
  const planElegido = planes.length === 0 ? TODOS : grupo ? `grupo:${grupo.id}` : planes[0]
  const elegirPlan = (valor: string) => {
    const g = BACKOFFICE_PLAN_FILTER_GROUPS.find((x) => valor === `grupo:${x.id}`)
    lista.cambiar({ planSlug: valor === TODOS ? null : g ? g.tiers.map((t) => t.slug).join(",") : valor })
  }

  const columnas: DataTableColumn<BackofficeProjectRow>[] = [
    {
      key: "nombre",
      header: "Obra",
      sortValue: ordenable,
      cell: (o) => (
        <span className="flex flex-col">
          <LinkAFicha tipo="proyectos" id={o.id}>
            {o.name}
          </LinkAFicha>
          {o.location ? <span className="text-meta text-ink-muted">{o.location}</span> : null}
        </span>
      ),
    },
    {
      key: "empresa",
      header: "Empresa",
      sortValue: ordenable,
      cell: (o) =>
        o.company ? (
          <LinkAFicha tipo="empresas" id={o.company.id} className="text-body">
            {o.company.name}
          </LinkAFicha>
        ) : (
          "—"
        ),
      hideBelow: "sm",
    },
    {
      key: "plan",
      header: "Plan",
      sortValue: ordenable,
      cell: (o) =>
        o.planName ? (
          <span className="flex flex-col">
            {o.planLabel ?? o.planName}
            <span className="text-meta text-ink-muted">{formatBillingIntervalLabel(o.billingInterval)}</span>
          </span>
        ) : (
          <span className="text-ink-muted">Sin plan</span>
        ),
      hideBelow: "md",
    },
    { key: "estado", header: "Estado", sortValue: ordenable, cell: (o) => <EstadoDeObra estado={o.subscriptionStatus} /> },
    {
      key: "monto",
      header: "Por mes",
      align: "end",
      sortValue: ordenable,
      cell: (o) => (o.amountUsd ? formatDashboardUsd(o.amountUsd) : "—"),
      hideBelow: "md",
    },
    {
      key: "deuda",
      header: "Deuda",
      align: "end",
      sortValue: ordenable,
      cell: (o) => (o.debtUsd > 0 ? <span className="font-semibold text-fn-danger">{formatDashboardUsd(o.debtUsd)}</span> : "—"),
    },
    {
      key: "superficie",
      header: "Superficie",
      align: "end",
      sortValue: ordenable,
      cell: (o) => (o.totalSurfaceM2 == null ? "—" : `${new Intl.NumberFormat("es-AR").format(o.totalSurfaceM2)} m²`),
      hideBelow: "lg",
    },
    { key: "miembros", header: "Equipo", align: "end", sortValue: ordenable, cell: (o) => o.memberCount, hideBelow: "lg" },
    { key: "alta", header: "Alta", sortValue: ordenable, cell: (o) => formatArgentinaTableDate(o.createdAt), hideBelow: "lg" },
  ]

  return (
    <div className="flex flex-col gap-block">
      <PageHeader
        title="Obras y suscripciones"
        description="Cada obra con su plan, su estado de pago y su facturación."
        actions={
          <Button onClick={() => setNueva(true)}>
            <Icon icon={Plus} /> Nueva obra
          </Button>
        }
      />
      {query.isError ? (
        <Notice
          tone="danger"
          action={
            <Button variant="outline" size="compact" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          }
        >
          No pudimos cargar las obras.
        </Notice>
      ) : null}
      <Segmented
        label="Estado de la suscripción"
        value={estados.length === 1 ? estados[0] : TODOS}
        onValueChange={(valor) => lista.cambiar({ status: valor === TODOS ? null : valor })}
        className="max-w-full self-start overflow-x-auto"
        options={[
          { value: TODOS, label: conCantidad("Todas", datos?.conteo.all) },
          ...BACKOFFICE_PROJECT_STATUS_FILTER_OPTIONS.map((e) => ({ value: e.id, label: conCantidad(e.label, datos?.conteo[e.id]) })),
        ]}
      />
      <ListToolbar
        search={{ value: lista.busqueda, onChange: lista.setBusqueda, placeholder: "Buscar obra, empresa o ubicación", label: "Buscar obras" }}
        filters={
          <Select value={planElegido} onValueChange={elegirPlan} size="compact" aria-label="Plan" className="w-52">
            <SelectItem value={TODOS}>Todos los planes</SelectItem>
            {BACKOFFICE_PLAN_FILTER_GROUPS.flatMap((g) => [
              <SelectItem key={g.id} value={`grupo:${g.id}`}>
                {g.label}
              </SelectItem>,
              ...(g.tiers.length > 1
                ? g.tiers.map((t) => (
                    <SelectItem key={t.slug} value={t.slug}>
                      {g.label} · {t.label}
                    </SelectItem>
                  ))
                : []),
            ])}
          </Select>
        }
        count={datos ? `${datos.totalCount} ${datos.totalCount === 1 ? "obra" : "obras"}` : undefined}
      />
      <DataTable
        caption="Obras y suscripciones"
        columns={columnas}
        rows={datos?.projects ?? []}
        getRowId={(o) => o.id}
        loading={query.isPending}
        sort={orden ?? { key: "alta", direction: "desc" }}
        onSortChange={(o) => lista.cambiar({ orden: escribirOrden(o) })}
        empty={<EmptyState icon={HardHat} size="compact" title="No hay obras con estos filtros" />}
        rowActions={(o) => <AccionesDeObra obra={o} onFacturacion={() => setFacturacion(o)} />}
      />
      <Paginacion pagina={datos?.page ?? 1} paginas={datos?.totalPages ?? 1} onCambiar={lista.irA} cargando={query.isFetching} />
      {nueva ? <NuevaObra onClose={() => setNueva(false)} /> : null}
      {facturacion ? (
        <PanelDeCobranza
          key={facturacion.id}
          obra={datos?.projects.find((o) => o.id === facturacion.id) ?? facturacion}
          onClose={() => setFacturacion(null)}
        />
      ) : null}
    </div>
  )
}
