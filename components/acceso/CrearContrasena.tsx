"use client"

import { useState, type FormEvent } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { PasswordInput } from "@/library/molecules/password-input/PasswordInput"
import { PASSWORD_REQUIREMENTS_HINT, validateNewPasswordFields } from "@/lib/auth/passwordValidation"

type Props = {
  boton: string
  cargando: string
  errorGeneral: string
  /** Guarda la contraseña. `ok`: ya está yendo a la pantalla que sigue (el botón queda cargando). */
  guardar: (password: string) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Con qué cuenta se guarda: lo usa el gestor de contraseñas del navegador. */
  email: string
}

/** Crear y confirmar la contraseña (invitación y confirmar registro). */
export function CrearContrasena({ boton, cargando, errorGeneral, guardar, email }: Props) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    const validacion = validateNewPasswordFields(password, confirm)
    setErrors({
      password: validacion.errors.password || undefined,
      confirm: validacion.errors.confirmPassword || undefined,
    })
    if (!validacion.ok) return

    setLoading(true)
    const resultado = await guardar(password).catch(() => ({ ok: false as const, error: errorGeneral }))
    if (resultado.ok) return
    setError(resultado.error)
    setLoading(false)
  }

  return (
    <form className="flex flex-col gap-group" noValidate onSubmit={submit}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <Field label="Crear contraseña" required description={PASSWORD_REQUIREMENTS_HINT} error={errors.password}>
        <PasswordInput
          name="password"
          autoComplete="new-password"
          withIcon={false}
          value={password}
          disabled={loading}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
      <Field label="Confirmar contraseña" required error={errors.confirm}>
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          withIcon={false}
          value={confirm}
          disabled={loading}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </Field>
      <Button type="submit" variant="ink" fullWidth loading={loading} loadingLabel={cargando}>
        {boton}
      </Button>
    </form>
  )
}
