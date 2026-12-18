"use client"

import { CircleCheck, Send } from "lucide-react"
import { useState } from "react"

import { enviarConsultaAction, type MotivoDeConsulta } from "@/app/ayuda/actions"
import { useEnLinea } from "@/lib/api/useEnLinea"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Textarea } from "@/library/atoms/input/Input"
import { Card } from "@/library/molecules/card/Card"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"

const MAXIMO = 4000

/**
 * El formulario de contacto del centro de ayuda: motivo y mensaje. El nombre, el mail, la obra y
 * la pantalla salen de la sesión y de dónde venía la persona: no hay que escribirlos.
 */
export function FormularioDeContacto({ desde, pantalla, email }: { desde: string | null; pantalla: string | null; email: string | null }) {
  const enLinea = useEnLinea()
  const [motivo, setMotivo] = useState<MotivoDeConsulta>("problema")
  const [mensaje, setMensaje] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviada, setEnviada] = useState<string | null>(null)

  if (enviada) {
    return (
      <Card className="items-start gap-group p-block" role="status">
        <span className="flex size-11 items-center justify-center rounded-control bg-fn-ok-canvas text-fn-ok" aria-hidden>
          <Icon icon={CircleCheck} size="sm" />
        </span>
        <div className="flex flex-col gap-related">
          <h2 className="text-section">Recibimos tu consulta</h2>
          <p className="text-body text-ink-muted">Te respondemos a {enviada}, en general en el día hábil.</p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setEnviada(null)
            setMensaje("")
          }}
        >
          Escribir otra consulta
        </Button>
      </Card>
    )
  }

  const enviar = async () => {
    if (mensaje.trim().length < 10) return setError("Contanos un poco más (al menos 10 caracteres).")
    setEnviando(true)
    setError(null)
    try {
      const resultado = await enviarConsultaAction({ motivo, mensaje, desde })
      if (!resultado.ok) return setError(resultado.error)
      setEnviada(resultado.email)
    } catch {
      setError("No pudimos enviar tu consulta. Revisá la conexión y probá de nuevo.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card className="p-block">
      <form
        className="flex flex-col gap-group"
        aria-labelledby="titulo-formulario"
        onSubmit={(event) => {
          event.preventDefault()
          void enviar()
        }}
      >
        <div className="flex flex-col gap-related">
          <h2 id="titulo-formulario" className="text-section">
            Escribinos
          </h2>
          <p className="text-meta text-ink-muted">
            {email ? `Te respondemos a ${email}.` : "Te respondemos al mail de tu cuenta."}
            {pantalla ? ` Le avisamos al equipo que venías de ${pantalla}.` : ""}
          </p>
        </div>
        {!enLinea ? <Notice tone="caution">Sin conexión. Para enviar la consulta necesitás señal.</Notice> : null}
        <div className="flex flex-col gap-related">
          <span className="text-label" id="motivo-de-consulta">
            Motivo
          </span>
          <Segmented
            label="Motivo"
            value={motivo}
            onValueChange={(v) => setMotivo(v as MotivoDeConsulta)}
            className="max-w-full self-start overflow-x-auto"
            options={[
              { value: "problema", label: "Tengo un problema" },
              { value: "duda", label: "Tengo una duda" },
              { value: "sugerencia", label: "Una sugerencia" },
            ]}
          />
        </div>
        <Field
          label="Mensaje"
          required
          error={error ?? undefined}
          description={`Qué querías hacer y qué pasó. ${mensaje.length > MAXIMO - 400 ? `Quedan ${MAXIMO - mensaje.length} caracteres.` : ""}`}
        >
          <Textarea
            value={mensaje}
            rows={6}
            maxLength={MAXIMO}
            onChange={(e) => {
              setMensaje(e.target.value)
              if (error) setError(null)
            }}
            placeholder="Ej.: cargué el avance del piso 3 y no me aparece en el Resumen."
          />
        </Field>
        <Button type="submit" loading={enviando} loadingLabel="Enviando" disabled={!enLinea} className="self-start">
          <Icon icon={Send} size="xs" /> Enviar consulta
        </Button>
      </form>
    </Card>
  )
}
