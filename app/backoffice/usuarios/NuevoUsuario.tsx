"use client"

import { useState, type FormEvent } from "react"

import { createBackofficeUser } from "@/app/backoffice/usuarios/actions"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Input } from "@/library/atoms/input/Input"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { isValidEmail } from "@/lib/landing/emailInput"

const FORMULARIO = "nuevo-usuario"

/** Alta de una persona: le llega un mail para confirmar y crear su contraseña. */
export function NuevoUsuario({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [datos, setDatos] = useState({ firstName: "", lastName: "", email: "", phone: "" })
  const [errores, setErrores] = useState<{ firstName?: string; email?: string }>({})
  const [error, setError] = useState("")
  const [enviando, setEnviando] = useState(false)

  const campo = (clave: keyof typeof datos) => ({
    value: datos[clave],
    disabled: enviando,
    onChange: (e: { target: { value: string } }) => {
      setDatos((d) => ({ ...d, [clave]: e.target.value }))
      setErrores((x) => ({ ...x, [clave]: undefined }))
    },
  })

  const crear = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    const email = datos.email.trim()
    const nuevos = {
      firstName: datos.firstName.trim() ? undefined : "El nombre es requerido.",
      email: !email ? "El correo electrónico es requerido." : isValidEmail(email) ? undefined : "Ingresá un correo electrónico válido.",
    }
    setErrores(nuevos)
    if (nuevos.firstName || nuevos.email) return
    setEnviando(true)
    const resultado = await createBackofficeUser(datos).catch(() => ({ ok: false as const, error: "No pudimos crear el usuario. Probá de nuevo." }))
    setEnviando(false)
    if (!resultado.ok) return setError(resultado.error)
    toast.success(`Enviamos un correo a ${email} para que complete el registro.`)
    void invalidar()
    onClose()
  }

  return (
    <Dialog open onOpenChange={(abierto) => (abierto || enviando ? null : onClose())}>
      <DialogContent
        title="Invitar persona"
        description="Le enviamos un correo con un enlace para confirmar el registro y crear su contraseña."
        footer={
          <>
            <Button variant="outline" disabled={enviando} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form={FORMULARIO} loading={enviando} loadingLabel="Enviando">
              Enviar invitación
            </Button>
          </>
        }
      >
        <form id={FORMULARIO} onSubmit={crear} noValidate className="flex flex-col gap-group">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="grid gap-group sm:grid-cols-2">
            <Field label="Nombre" required error={errores.firstName}>
              <Input autoComplete="off" {...campo("firstName")} />
            </Field>
            <Field label="Apellido" optional>
              <Input autoComplete="off" {...campo("lastName")} />
            </Field>
          </div>
          <Field label="Correo electrónico" required error={errores.email}>
            <Input type="email" autoComplete="off" placeholder="correo@ejemplo.com" {...campo("email")} />
          </Field>
          <Field label="Teléfono" optional>
            <Input type="tel" autoComplete="off" placeholder="+54 11 1234 5678" {...campo("phone")} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  )
}
