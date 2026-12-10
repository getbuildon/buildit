"use client"

import { Suspense } from "react"

import { CreateProjectLoadingScreen } from "@/components/projects/new/CreateProjectLoadingScreen"
import { CreateNewProjectView } from "@/components/projects/new/CreateNewProjectView"
import { CreateNewProjectView as CreateNewProjectViewAnterior } from "@/components/disenio-anterior/CreateNewProjectView"
import { InterruptorDeDiseno, useDisenoAnterior } from "@/components/disenio-anterior/InterruptorDeDiseno"
import withAuth from "@/hoc/withAuth"

function NewProjectPageContent() {
  // Diseño anterior o propuesta, mientras el cliente valida (ver InterruptorDeDiseno).
  const anterior = useDisenoAnterior()
  if (!anterior) return <CreateNewProjectView />
  return (
    <div className="flex flex-col bg-canvas pb-group">
      <CreateNewProjectViewAnterior />
      <InterruptorDeDiseno />
    </div>
  )
}

function NewProjectPage() {
  return (
    <Suspense fallback={<CreateProjectLoadingScreen />}>
      <NewProjectPageContent />
    </Suspense>
  )
}

export default withAuth(NewProjectPage)
