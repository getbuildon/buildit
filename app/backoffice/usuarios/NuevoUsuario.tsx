"use client"

import { useState, type FormEvent } from "react"

import { invitarPersona } from "@/app/backoffice/altas"
import { aVinculos, SelectorDeVinculos, vinculosVacios } from "@/components/backoffice-shell/SelectorDeVinculos"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Input } from "@/library/atoms/input/Input"
import { Sheet, SheetContent } from "@/library/organisms/sheet/Sheet"
import { Field } from "@/library/molecules/field/Field"
import { conFormato } from "@/components/backoffice-shell/conFormato"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { Notice } from "@/library/molecules/notice/Notice"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { errorDeMail, errorDeTelefono } from "@/lib/backoffice/validaciones"

const FORMULARIO = "nuevo-usuario"

/** Alta de una persona, con su empresa y sus obras: le llega un mail para confirmar y crear su contraseña. */
export function NuevoUsuario({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const invalidar = useInvalidateBackoffice()
  const [datos, setDatos] = useState({ firstName: "", lastName: "", email: "", phone: "" })
  const [errores, setErrores] = useState<{ firstName?: string; email?: string; phone?: string }>({})
  const [vinculos, setVinculos] = useState(() => vinculosVacios())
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
      email: errorDeMail(datos.email),
      phone: errorDeTelefono(datos.phone),
    }
    setErrores(nuevos)
    if (Object.values(nuevos).some(Boolean)) return
    setEnviando(true)
    const resultado = await invitarPersona(datos, aVinculos(vinculos)).catch(() => ({ ok: false as const, error: "No pudimos crear el usuario. Probá de nuevo." }))
    setEnviando(false)
    if (!resultado.ok) return setError(resultado.error)
    if (resultado.aviso) toast.error(resultado.aviso)
    else toast.success(`Enviamos un correo a ${email} para que complete el registro.`)
    void invalidar()
    onClose()
  }

  return (
    <Sheet open onOpenChange={(abierto) => (abierto || enviando ? null : onClose())}>
      <SheetContent
        className="sm:w-[min(92vw,34rem)]"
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
        <form id={FORMULARIO} onSubmit={crear} noValidate className="flex flex-col gap-group p-group">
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
            <FormattedInput format="email" autoComplete="off" {...conFormato(campo("email"))} />
          </Field>
          <Field label="Teléfono" optional error={errores.phone}>
            <FormattedInput format="phone" autoComplete="off" {...conFormato(campo("phone"))} />
          </Field>
          <section aria-labelledby="accesos" className="flex flex-col gap-group border-t border-line pt-block">
            <div className="flex flex-col gap-related">
              <h3 id="accesos" className="text-section">
                Empresa y obras
              </h3>
              <p className="text-meta text-ink-muted">Opcional: también se puede hacer después desde su ficha.</p>
            </div>
            <SelectorDeVinculos valor={vinculos} onCambiar={setVinculos} />
          </section>
        </form>
      </SheetContent>
    </Sheet>
  )
}
