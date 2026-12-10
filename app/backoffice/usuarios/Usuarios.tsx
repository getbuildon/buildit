"use client"

import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { UserPlus, Users } from "lucide-react"

import type { BackofficeUserRow } from "@/app/backoffice/usuarios/actions"
import { leerUsuariosDelBackoffice } from "@/lib/api/backoffice"
import { AccionesDeUsuario } from "@/app/backoffice/usuarios/AccionesDeUsuario"
import { nombreDeUsuario } from "@/app/backoffice/usuarios/nombreDeUsuario"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { NuevoUsuario } from "@/app/backoffice/usuarios/NuevoUsuario"
import { Paginacion } from "@/components/backoffice-shell/Paginacion"
import { useListaEnLaDireccion } from "@/components/backoffice-shell/useListaEnLaDireccion"
import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { ListToolbar } from "@/library/organisms/list-toolbar/ListToolbar"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { BACKOFFICE_USERS_PAGE_SIZE, resolveBackofficeUsersStatusFilter, parseBackofficeUsersStatusFilters } from "@/lib/backoffice/usuariosQuery"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"
import { conCantidad } from "@/components/backoffice-shell/conCantidad"
import { escribirOrden, leerOrden, ordenable, ORDENES_DE_USUARIOS } from "@/lib/backoffice/ordenDeLista"

/** Usuarios: todas las personas con cuenta (Propuesta del catálogo). */

export function Usuarios() {
  const lista = useListaEnLaDireccion()
  const [invitar, setInvitar] = useState(false)

  const estados = parseBackofficeUsersStatusFilters(lista.params.get("status") ?? undefined)
  const ver = resolveBackofficeUsersStatusFilter(estados)

  const orden = leerOrden(lista.params.get("orden"), ORDENES_DE_USUARIOS)

  const query = useQuery({
    queryKey: [...backofficeQueryKeys.usuarios({ page: lista.pagina, search: lista.q, statuses: estados }), orden ?? null],
    queryFn: () => leerUsuariosDelBackoffice({ page: lista.pagina, pageSize: BACKOFFICE_USERS_PAGE_SIZE, search: lista.q, statuses: estados, orden }),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    placeholderData: keepPreviousData,
  })

  const columnas: DataTableColumn<BackofficeUserRow>[] = [
    {
      key: "nombre",
      header: "Persona",
      sortValue: ordenable,
      cell: (u) => (
        <span className="flex items-center gap-compact">
          <Avatar name={nombreDeUsuario(u)} src={u.avatarUrl} size="sm" />
          <span className="flex min-w-0 flex-col">
            <LinkAFicha tipo="usuarios" id={u.id}>{nombreDeUsuario(u)}</LinkAFicha>
            <span className="text-meta break-all text-ink-muted">{u.email}</span>
            {u.phone ? <span className="text-meta text-ink-muted">{u.phone}</span> : null}
          </span>
        </span>
      ),
    },
    {
      key: "empresa",
      header: "Empresas",
      sortValue: ordenable,
      cell: (u) =>
        u.memberships.length > 0 ? (
          <span className="flex flex-col">
            {u.memberships.map((m, i) => (
              <span key={i}>
                <LinkAFicha tipo="empresas" id={m.companyId} className="text-body">
                  {m.companyName}
                </LinkAFicha>{" "}
                <span className="text-meta text-ink-muted">{m.role}</span>
              </span>
            ))}
          </span>
        ) : (
          <span className="text-ink-muted">Ninguna</span>
        ),
      hideBelow: "md",
    },
    { key: "obras", header: "Obras", align: "end", sortValue: ordenable, cell: (u) => u.collaborationProjectCount, hideBelow: "lg" },
    {
      key: "estado",
      header: "Cuenta",
      sortValue: ordenable,
      cell: (u) =>
        u.isActive ? (
          <Badge tone="ok" size="compact">
            Confirmada
          </Badge>
        ) : (
          <Badge tone="caution" size="compact">
            Sin confirmar
          </Badge>
        ),
    },
    { key: "alta", header: "Alta", sortValue: ordenable, cell: (u) => formatArgentinaTableDate(u.createdAt), hideBelow: "lg" },
  ]

  const total = query.data?.totalCount
  const conteo = query.data?.conteo
  return (
    <div className="flex flex-col gap-block">
      <PageHeader
        title="Usuarios"
        description="Todas las personas con cuenta en BuildOn."
        actions={
          <Button onClick={() => setInvitar(true)}>
            <Icon icon={UserPlus} /> Invitar persona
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
          No pudimos cargar los usuarios.
        </Notice>
      ) : null}
      <Segmented
        label="Qué ver"
        value={ver}
        onValueChange={(valor) => lista.cambiar({ status: valor === "all" ? null : valor })}
        className="max-w-full self-start overflow-x-auto"
        options={[
          { value: "all", label: conCantidad("Todos", conteo?.all) },
          { value: "active", label: conCantidad("Confirmados", conteo?.active) },
          { value: "inactive", label: conCantidad("Sin confirmar", conteo?.inactive) },
        ]}
      />
      <ListToolbar
        search={{ value: lista.busqueda, onChange: lista.setBusqueda, placeholder: "Buscar por nombre, mail o empresa", label: "Buscar usuarios" }}
        count={total == null ? undefined : `${total} ${total === 1 ? "persona" : "personas"}`}
      />
      <DataTable
        caption="Usuarios"
        columns={columnas}
        rows={query.data?.users ?? []}
        getRowId={(u) => u.id}
        loading={query.isPending}
        sort={orden ?? { key: "alta", direction: "desc" }}
        onSortChange={(o) => lista.cambiar({ orden: escribirOrden(o) })}
        empty={<EmptyState icon={Users} size="compact" title="No hay personas con estos filtros" />}
        rowActions={(u) => <AccionesDeUsuario usuario={u} />}
      />
      <Paginacion pagina={query.data?.page ?? 1} paginas={query.data?.totalPages ?? 1} onCambiar={lista.irA} cargando={query.isFetching} />

      {invitar ? <NuevoUsuario onClose={() => setInvitar(false)} /> : null}
    </div>
  )
}
