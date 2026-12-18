"use client"

import { MiPerfilCargando } from "@/components/perfil/MiPerfilCargando"

/** Mi perfil fuera de una obra mientras carga: el mismo marco que app/perfil/page.tsx. */
export function PerfilPageSkeleton() {
  return (
    <div className="fixed inset-0 min-h-dvh overflow-y-auto bg-canvas px-(--layout-margin) py-block text-ink">
      <div className="mx-auto w-full max-w-page">
        <MiPerfilCargando showBackButton />
      </div>
    </div>
  )
}
