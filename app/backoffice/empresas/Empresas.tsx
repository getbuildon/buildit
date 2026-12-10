"use client"

import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Building2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"

import { deleteBackofficeCompany, type BackofficeCompanyRow } from "@/app/backoffice/empresas/actions"
import { leerEmpresasDelBackoffice } from "@/lib/api/backoffice"
import { DialogoDeEmpresa } from "@/app/backoffice/empresas/DialogoDeEmpresa"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Paginacion } from "@/components/backoffice-shell/Paginacion"
import { useListaEnLaDireccion } from "@/components/backoffice-shell/useListaEnLaDireccion"
import { useToast } from "@/components/ui/toast"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Notice } from "@/library/molecules/notice/Notice"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { ListToolbar } from "@/library/organisms/list-toolbar/ListToolbar"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { BACKOFFICE_EMPRESAS_PAGE_SIZE } from "@/lib/backoffice/empresasQuery"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { escribirOrden, leerOrden, ordenable, ORDENES_DE_EMPRESAS } from "@/lib/backoffice/ordenDeLista"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

/** Empresas: las cuentas de cada constructora, con su dueño y su gente (Propuesta del catálogo). */
export function Empresas() {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const lista = useListaEnLaDireccion()
  const [abierta, setAbierta] = useState<BackofficeCompanyRow | "nueva" | null>(null)
  const [borrar, setBorrar] = useState<BackofficeCompanyRow | null>(null)

  const orden = leerOrden(lista.params.get("orden"), ORDENES_DE_EMPRESAS)

  const query = useQuery({
    queryKey: [...backofficeQueryKeys.empresas({ page: lista.pagina, search: lista.q }), orden ?? null],
    queryFn: () => leerEmpresasDelBackoffice({ page: lista.pagina, pageSize: BACKOFFICE_EMPRESAS_PAGE_SIZE, search: lista.q, orden }),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    placeholderData: keepPreviousData,
  })
  const columnas: DataTableColumn<BackofficeCompanyRow>[] = [
    {
      key: "nombre",
      header: "Empresa",
      sortValue: ordenable,
      cell: (e) => (
        <span className="flex flex-col">
          <LinkAFicha tipo="empresas" id={e.id}>
            {e.name}
          </LinkAFicha>
          <span className="text-meta text-ink-muted">{[e.legalName, e.taxId].filter(Boolean).join(" · ") || "Sin datos fiscales"}</span>
        </span>
      ),
    },
    {
      key: "dueno",
      header: "Dueño de la cuenta",
      sortValue: ordenable,
      cell: (e) =>
        e.owner ? (
          <span className="flex flex-col">
            <LinkAFicha tipo="usuarios" id={e.owner.userId} className="text-body">
              {e.owner.name}
            </LinkAFicha>
            <span className="text-meta text-ink-muted">{e.owner.email}</span>
          </span>
        ) : (
          <Badge tone="caution" size="compact">
            Sin dueño
          </Badge>
        ),
    },
    { key: "obras", header: "Obras", align: "end", sortValue: ordenable, cell: (e) => e.projectCount, hideBelow: "sm" },
    {
      key: "deuda",
      header: "Deuda",
      align: "end",
      sortValue: ordenable,
      cell: (e) => (e.debtUsd > 0 ? <span className="font-semibold text-fn-danger">{formatDashboardUsd(e.debtUsd)}</span> : "—"),
      hideBelow: "sm",
    },
    {
      key: "personas",
      header: "Personas",
      align: "end",
      sortValue: ordenable,
      // V11-18: lleva a la ficha, donde están las personas con enlace a cada una.
      cell: (e) =>
        e.memberCount > 0 ? (
          <LinkAFicha tipo="empresas" id={e.id} className="text-body" etiqueta={`Ver las personas de ${e.name}`}>
            {e.memberCount}
          </LinkAFicha>
        ) : (
          0
        ),
      hideBelow: "md",
    },
    { key: "pais", header: "País", sortValue: ordenable, cell: (e) => e.country ?? "—", hideBelow: "lg" },
    { key: "alta", header: "Alta", sortValue: ordenable, cell: (e) => formatArgentinaTableDate(e.createdAt), hideBelow: "lg" },
  ]

  const total = query.data?.totalCount
  return (
    <div className="flex flex-col gap-block">
      <PageHeader
        title="Empresas"
        description="Las cuentas de cada constructora, con su dueño y su gente."
        actions={
          <Button onClick={() => setAbierta("nueva")}>
            <Icon icon={Plus} /> Nueva empresa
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
          No pudimos cargar las empresas.
        </Notice>
      ) : null}
      <ListToolbar
        search={{ value: lista.busqueda, onChange: lista.setBusqueda, placeholder: "Buscar por nombre, razón social, dueño, país o CUIT", label: "Buscar empresas" }}
        count={total == null ? undefined : `${total} ${total === 1 ? "empresa" : "empresas"}`}
      />
      <DataTable
        caption="Empresas"
        columns={columnas}
        rows={query.data?.companies ?? []}
        getRowId={(e) => e.id}
        loading={query.isPending}
        sort={orden ?? { key: "alta", direction: "desc" }}
        onSortChange={(o) => lista.cambiar({ orden: escribirOrden(o) })}
        empty={<EmptyState icon={Building2} size="compact" title={lista.q ? "No encontramos empresas con esa búsqueda" : "Todavía no hay empresas"} />}
        rowActions={(e) => (
          <Menu>
            <MenuTrigger asChild>
              <IconButton icon={MoreHorizontal} label={`Acciones de ${e.name}`} size="compact" tooltip={false} />
            </MenuTrigger>
            <MenuContent>
              <MenuItem icon={Pencil} onSelect={() => setAbierta(e)}>
                Editar datos
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={Trash2} tone="danger" onSelect={() => setBorrar(e)}>
                Eliminar
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
      />
      <Paginacion pagina={query.data?.page ?? 1} paginas={query.data?.totalPages ?? 1} onCambiar={lista.irA} cargando={query.isFetching} />

      {abierta ? <DialogoDeEmpresa empresa={abierta === "nueva" ? null : abierta} onClose={() => setAbierta(null)} /> : null}
      <ConfirmDialog
        open={borrar !== null}
        onOpenChange={(abierto) => (abierto ? null : setBorrar(null))}
        title={`¿Eliminar ${borrar?.name ?? ""}?`}
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar empresa"
        tone="danger"
        onConfirm={async () => {
          if (!borrar) return
          const resultado = await deleteBackofficeCompany(borrar.id).catch(() => ({ ok: false as const, error: "No pudimos eliminar la empresa." }))
          if (!resultado.ok) {
            toast.error(resultado.error)
            return
          }
          toast.success("Empresa eliminada.")
          void invalidar()
        }}
      />
    </div>
  )
}
