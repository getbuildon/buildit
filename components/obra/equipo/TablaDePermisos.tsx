"use client"

import { Check, Info, X } from "lucide-react"

import { Icon } from "@/library/atoms/icon/Icon"
import { Tooltip } from "@/library/atoms/tooltip/Tooltip"
import { cn } from "@/library/lib/cn"

import {
  getProjectPermissionColumnIndex,
  PROJECT_PERMISSION_DISPLAY_COLUMNS,
  PROJECT_PERMISSION_TABLE,
  PROJECT_ROLE_PERMISSION_TOOLTIPS,
  PROJECT_USER_TYPE_SHORT_DESCRIPTION,
  type ProjectPermissionValue,
} from "@/lib/project/projectPermissions"

/** Un casillero de la tabla: ✓ o ✕, con la palabra para el lector de pantalla. */
function Casillero({ valor }: { valor: ProjectPermissionValue }) {
  if (valor === false) {
    return (
      <span className="text-fn-danger">
        <Icon icon={X} size="sm" />
        <span className="sr-only">No</span>
      </span>
    )
  }
  return (
    <span className="inline-flex flex-col items-center text-fn-ok">
      <Icon icon={Check} size="sm" />
      <span className="sr-only">Sí</span>
      {valor === "unitOnly" ? <span className="text-micro font-regular text-ink-muted">Su unidad</span> : null}
    </span>
  )
}

/**
 * Qué puede hacer cada tipo de usuario. Con `conDescripciones`, lo que hace cada tipo queda a
 * la vista bajo su nombre; sin eso, en el ícono de info de la columna.
 */
export function TablaDePermisos({ conDescripciones = false }: { conDescripciones?: boolean }) {
  return (
    <div role="region" aria-label="Tabla de permisos" tabIndex={0} className="relative focus-ring overflow-x-auto rounded-control">
      <table className="w-full min-w-160 border-collapse text-body">
        <caption className="sr-only">Qué puede hacer cada tipo de usuario</caption>
        <thead>
          <tr className="border-b-2 border-line">
            <th scope="col" className="h-10 w-40 px-group text-left text-meta font-regular text-ink-muted">
              Pantalla / Acción
            </th>
            {PROJECT_PERMISSION_DISPLAY_COLUMNS.map((columna) => {
              const ayuda = PROJECT_ROLE_PERMISSION_TOOLTIPS[columna]
              return (
                <th key={columna} scope="col" className={cn("px-compact text-center text-label", conDescripciones ? "py-snug align-top" : "h-10")}>
                  <span className="inline-flex items-center gap-1.5">
                    {columna}
                    {conDescripciones ? null : (
                    <Tooltip
                      content={
                        <span className="flex flex-col gap-related text-center">
                          <span>{ayuda.description}</span>
                          <span className="opacity-75">{ayuda.roles}</span>
                        </span>
                      }
                    >
                      <button
                        type="button"
                        aria-label={`Qué hace un ${columna}`}
                        className="focus-ring grid size-6 cursor-help place-items-center rounded-pill text-ink-muted"
                      >
                        <Icon icon={Info} size="xs" />
                      </button>
                    </Tooltip>
                    )}
                  </span>
                  {conDescripciones ? (
                    <span className="mt-related block text-meta font-regular text-ink-muted">{PROJECT_USER_TYPE_SHORT_DESCRIPTION[columna]}</span>
                  ) : null}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {PROJECT_PERMISSION_TABLE.map((fila, indice) => (
            <tr key={fila.action} className={cn("border-b border-line last:border-b-0", indice % 2 === 1 && "bg-canvas-sunken")}>
              <th scope="row" className="h-11 px-group text-left font-regular">
                {fila.action}
              </th>
              {PROJECT_PERMISSION_DISPLAY_COLUMNS.map((columna) => (
                <td key={columna} className="text-center">
                  <Casillero valor={fila.values[getProjectPermissionColumnIndex(columna)] ?? false} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
