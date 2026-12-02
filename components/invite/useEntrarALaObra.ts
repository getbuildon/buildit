"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"

/** Va a la obra recién aceptada; antes, marca para releer la lista de obras (no la tiene). */
export function useEntrarALaObra() {
  const queryClient = useQueryClient()
  const router = useRouter()
  return (destino: string) => {
    void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "api" && queryKey[2] === "arranque" })
    router.replace(destino)
  }
}
