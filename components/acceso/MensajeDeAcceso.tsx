"use client"

import NextLink from "next/link"
import { MailCheck } from "lucide-react"
import { useEffect, type ReactNode } from "react"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Icon } from "@/library/atoms/icon/Icon"
import { Link } from "@/library/atoms/link/Link"
import { installFocusModality } from "@/library/foundations/focus/modality"
import { CenteredLayout } from "@/library/layouts/auth/AuthLayout"
import { MessageCard } from "@/library/organisms/auth/Auth"

/**
 * Invitaciones y confirmar registro, con la librería BuildOn: son «Invitación no válida»,
 * «Sesión incorrecta» y «Confirmar registro» de «Pantallas/Acceso» del catálogo.
 */

/** Una card con un mensaje y qué hacer: por defecto, el link al inicio de sesión. */
export function MensajeDeAcceso({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  useEffect(() => installFocusModality(), [])
  return (
    <CenteredLayout>
      <MessageCard media={<Icon icon={MailCheck} size="lg" className="text-ink-muted" />} title={title} description={description}>
        {children ?? (
          <Link asChild className="self-center">
            <NextLink href="/acceso-equipo">Ir al inicio de sesión</NextLink>
          </Link>
        )}
      </MessageCard>
    </CenteredLayout>
  )
}

/** La card de bienvenida: avatar con iniciales, saludo y el paso a completar. */
export function BienvenidaDeAcceso({
  persona,
  saludo,
  description,
  children,
}: {
  persona: string
  saludo: string
  description: ReactNode
  children: ReactNode
}) {
  useEffect(() => installFocusModality(), [])
  return (
    <CenteredLayout dimmed>
      <MessageCard media={<Avatar name={persona} size="xl" tone="naranja" />} title={`¡Hola ${saludo}!`} description={description}>
        {children}
      </MessageCard>
    </CenteredLayout>
  )
}
