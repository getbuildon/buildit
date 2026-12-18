"use client"

import { useState, type ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"

import { AyudaGlobal } from "@/components/ayuda/AyudaGlobal"
import { AppRouteLoadingProvider } from "@/components/navigation/AppRouteLoadingProvider"
import { TemaPorPantalla } from "@/components/providers/TemaPorPantalla"
import { SoloEnLaApp } from "@/components/providers/SoloEnLaApp"
import { ToastProvider } from "@/components/ui/toast"

type AppProvidersProps = {
  children: ReactNode
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(createQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      <AppRouteLoadingProvider>
        <ToastProvider>
          {children}
          <AyudaGlobal />
        </ToastProvider>
      </AppRouteLoadingProvider>
      <SoloEnLaApp />
      <TemaPorPantalla />
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}