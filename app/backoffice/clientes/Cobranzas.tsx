"use client"

import { useState } from "react"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { CircleDollarSign, HandCoins, MoreHorizontal, Plus, Receipt, Wallet } from "lucide-react"

import { PanelDeCobranza } from "@/app/backoffice/clientes/PanelDeCobranza"
import type { BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { leerMetricasDelResumen, leerObrasDelBackoffice, leerTotalesDeCobranza } from "@/lib/api/backoffice"
import { conCantidad } from "@/components/backoffice-shell/conCantidad"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Paginacion } from "@/components/backoffice-shell/Paginacion"
import { useListaEnLaDireccion } from "@/components/backoffice-shell/useListaEnLaDireccion"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { EsqueletoDeMetrica } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { ListToolbar } from "@/library/organisms/list-toolbar/ListToolbar"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"
import { escribirOrden, leerOrden, ordenable, ORDENES_DE_OBRAS } from "@/lib/backoffice/ordenDeLista"
import { BACKOFFICE_PROYECTOS_PAGE_SIZE } from "@/lib/backoffice/proyectosQuery"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

/** Cobranzas: las suscripciones son por obra, así que se cobra obra por obra. */

const POR_DEUDA = { key: "deuda", direction: "desc" } as const
const obras = (n: number) => `${n} ${n === 1 ? "obra" : "obras"}`

export function Cobranzas() {
  const lista = useListaEnLaDireccion()
  const [abierta, setAbierta] = useState<{ obra: BackofficeProjectRow; pago: boolean } | null>(null)
  const orden = leerOrden(lista.params.get("orden"), ORDENES_DE_OBRAS)

  const totales = useQuery({
    queryKey: [...backofficeQueryKeys.all, "cobranzas"],
    queryFn: () => leerTotalesDeCobranza(),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  const queryClient = useQueryClient()
  const mes = useQuery({
    queryKey: backofficeQueryKeys.dashboard({ period: "this_month" }),
    // Con el servidor de datos sale de lo mismo que lee el Resumen (si ya se leyó, no pide nada).
    queryFn: async () => (await leerMetricasDelResumen(queryClient, { period: "this_month" }))[0],
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })

  // Sin elegir nada: las que deben; si ninguna debe (o se está buscando), todas.
  const elegido = lista.params.get("ver")
  const sinElegir = !lista.q && totales.data?.obrasConDeuda !== 0 ? "deuda" : "todas"
  const ver = elegido === "deuda" || elegido === "todas" ? elegido : sinElegir

  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "cobranzas-por-obra", { pagina: lista.pagina, q: lista.q, ver, orden: orden ?? null }],
    queryFn: () =>
      leerObrasDelBackoffice({
        page: lista.pagina,
        pageSize: BACKOFFICE_PROYECTOS_PAGE_SIZE,
        search: lista.q,
        conDeuda: ver === "deuda",
        orden: orden ?? POR_DEUDA,
      }),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    placeholderData: keepPreviousData,
  })
  const datos = query.data

  const columnas: DataTableColumn<BackofficeProjectRow>[] = [
    {
      key: "nombre",
      header: "Obra",
      sortValue: ordenable,
      cell: (o) => (
        <button
          type="button"
          onClick={() => setAbierta({ obra: o, pago: false })}
          className="focus-ring cursor-pointer rounded-box text-left text-label underline-offset-4 hover:underline"
        >
          {o.name}
        </button>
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
          <span className="text-ink-muted">Sin empresa</span>
        ),
    },
    {
      key: "plan",
      header: "Plan",
      sortValue: ordenable,
      cell: (o) => o.planLabel ?? o.planName ?? <span className="text-ink-muted">Sin plan</span>,
      hideBelow: "lg",
    },
    {
      key: "monto",
      header: "Por mes",
      align: "end",
      sortValue: ordenable,
      cell: (o) =>
        o.amountUsd ? (
          <span className="flex flex-col items-end">
            {formatDashboardUsd(o.amountUsd)}
            {o.billingInterval === "annual" ? <span className="text-meta text-ink-muted">anual</span> : null}
          </span>
        ) : (
          "—"
        ),
      hideBelow: "sm",
    },
    {
      key: "deuda",
      header: "Deuda vencida",
      align: "end",
      sortValue: ordenable,
      cell: (o) => (o.debtUsd > 0 ? <span className="font-semibold text-fn-danger">{formatDashboardUsd(o.debtUsd)}</span> : "—"),
    },
    {
      key: "porCobrar",
      header: "Saldo pendiente",
      align: "end",
      sortValue: ordenable,
      cell: (o) => (o.porCobrarUsd > 0 ? formatDashboardUsd(o.porCobrarUsd) : "—"),
      hideBelow: "lg",
    },
    {
      key: "ultimoPago",
      header: "Último pago",
      sortValue: ordenable,
      cell: (o) => (o.lastPayment ? formatArgentinaTableDate(o.lastPayment.at) : "—"),
      hideBelow: "md",
    },
  ]

  return (
    <div className="flex flex-col gap-block">
      <PageHeader title="Cobranzas" description="Qué paga cada obra, cuáles deben y cuándo pagaron por última vez." />

      {query.isError || totales.isError ? (
        <Notice
          tone="danger"
          action={
            <Button
              variant="outline"
              size="compact"
              onClick={() => {
                void query.refetch()
                void totales.refetch()
              }}
            >
              Reintentar
            </Button>
          }
        >
          No pudimos cargar las cobranzas.
        </Notice>
      ) : null}

      <MetricStrip className="lg:grid-cols-3">
        {totales.data ? (
          <>
            <MetricCard
              label="Ingreso mensual"
              icon={CircleDollarSign}
              value={formatDashboardUsd(totales.data.porMes)}
              hint="Suscripciones activas y al día"
            />
            <MetricCard
              label="Deuda vencida"
              icon={Wallet}
              value={formatDashboardUsd(totales.data.deuda)}
              hint={`${obras(totales.data.obrasConDeuda)} de ${totales.data.empresasConDeuda} ${totales.data.empresasConDeuda === 1 ? "empresa" : "empresas"}`}
            />
          </>
        ) : (
          <>
            <EsqueletoDeMetrica ayuda />
            <EsqueletoDeMetrica ayuda />
          </>
        )}
        {mes.data ? (
          <MetricCard label="Cobrado este mes" icon={HandCoins} value={formatDashboardUsd(mes.data.snapshot.collectedUsd)} />
        ) : mes.isError ? (
          <MetricCard label="Cobrado este mes" icon={HandCoins} value="—" hint="No pudimos cargarlo" />
        ) : (
          <EsqueletoDeMetrica />
        )}
      </MetricStrip>

      <Segmented
        label="Qué ver"
        value={ver}
        onValueChange={(valor) => lista.cambiar({ ver: valor })}
        className="self-start"
        options={[
          { value: "deuda", label: conCantidad("Con deuda", datos?.conDeuda) },
          { value: "todas", label: conCantidad("Todas", datos?.conteo.all) },
        ]}
      />
      <ListToolbar
        search={{ value: lista.busqueda, onChange: lista.setBusqueda, placeholder: "Buscar obra, empresa o ubicación", label: "Buscar cobranzas" }}
        count={datos ? obras(datos.totalCount) : undefined}
      />
      <DataTable
        caption="Cobranzas por obra"
        columns={columnas}
        rows={datos?.projects ?? []}
        getRowId={(o) => o.id}
        loading={query.isPending}
        sort={orden ?? POR_DEUDA}
        onSortChange={(o) => lista.cambiar({ orden: escribirOrden(o) })}
        empty={
          <EmptyState
            icon={Receipt}
            size="compact"
            title={lista.q ? "No encontramos obras con esa búsqueda" : ver === "deuda" ? "Ninguna obra debe" : "Todavía no hay obras"}
          />
        }
        rowActions={(o) => (
          <Menu>
            <MenuTrigger asChild>
              <IconButton icon={MoreHorizontal} label={`Acciones de ${o.name}`} size="compact" tooltip={false} />
            </MenuTrigger>
            <MenuContent>
              <MenuItem icon={Receipt} onSelect={() => setAbierta({ obra: o, pago: false })}>
                Ver movimientos
              </MenuItem>
              <MenuItem icon={Plus} onSelect={() => setAbierta({ obra: o, pago: true })}>
                Registrar pago
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
      />
      <Paginacion pagina={datos?.page ?? 1} paginas={datos?.totalPages ?? 1} onCambiar={lista.irA} cargando={query.isFetching} />

      {abierta ? (
        <PanelDeCobranza
          key={abierta.obra.id}
          obra={datos?.projects.find((o) => o.id === abierta.obra.id) ?? abierta.obra}
          registrarPago={abierta.pago}
          onClose={() => setAbierta(null)}
        />
      ) : null}
    </div>
  )
}
