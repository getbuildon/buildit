"use client"

import { CreditCard } from "lucide-react"
import type { ReactNode } from "react"

import { EmptyState } from "@/library/molecules/empty-state/EmptyState"

import type { ProjectSubscriptionSummary } from "@/lib/company/subscriptionTypes"

/**
 * Suscripciones de la empresa armadas con la librería BuildOn: una tarjeta por obra con
 * el plan, los cupos de miembros y clientes, el precio y el método de pago. Solo lectura.
 */

type SuscripcionesViewProps = {
  subscriptions: ProjectSubscriptionSummary[]
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-snug">
      <h3 className="text-label font-semibold text-ink">{titulo}</h3>
      <div className="flex flex-col gap-related text-body text-ink">{children}</div>
    </div>
  )
}

function TarjetaDeSuscripcion({ subscription }: { subscription: ProjectSubscriptionSummary }) {
  return (
    <article
      aria-label={`${subscription.planName} · ${subscription.projectName}`}
      className="flex flex-col gap-group rounded-surface border border-line bg-canvas-raised p-group shadow-hint sm:p-block"
    >
      <div className="flex flex-col gap-snug border-b border-line pb-group sm:flex-row sm:items-baseline sm:gap-block">
        <div className="flex flex-col gap-related">
          <h2 className="text-section font-regular text-ink">{subscription.planName}</h2>
          <p className="text-body text-ink-muted">{subscription.surfaceLabel}</p>
        </div>
        <p className="text-reading font-medium text-ink">{subscription.projectName}</p>
      </div>

      <div className="grid gap-block sm:grid-cols-2 xl:grid-cols-4">
        <Dato titulo="Miembros">
          <p>Admins: {subscription.members.admins}</p>
          <p>Supervisores: {subscription.members.supervisors}</p>
          <p>Operadores: {subscription.members.operators}</p>
        </Dato>
        <Dato titulo="Clientes">
          <p>{subscription.clients}</p>
        </Dato>
        <Dato titulo="Precio">
          <p>{subscription.price}</p>
          <p className="text-meta text-ink-muted">{subscription.billingNote}</p>
        </Dato>
        <Dato titulo="Método de Pago">
          <p>{subscription.paymentMethod}</p>
          <p>
            <span aria-hidden>**** **** **** </span>
            <span className="sr-only">Tarjeta terminada en </span>
            {subscription.cardLast4}
          </p>
        </Dato>
      </div>
    </article>
  )
}

export function SuscripcionesView({ subscriptions }: SuscripcionesViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-240 flex-col gap-group py-compact sm:gap-block sm:py-block">
      <h1 className="text-headline">Suscripciones</h1>

      {subscriptions.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Sin suscripciones"
          description="No hay proyectos activos con suscripción en esta empresa."
          className="rounded-surface border border-dashed border-line bg-canvas-raised shadow-hint"
        />
      ) : (
        <div className="flex flex-col gap-block">
          {subscriptions.map((subscription) => (
            <TarjetaDeSuscripcion key={subscription.projectId} subscription={subscription} />
          ))}
        </div>
      )}
    </div>
  )
}
