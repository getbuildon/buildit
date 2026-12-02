"use client"

import NextLink from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"

import { CampoDeCorreo, PantallaDeAcceso } from "@/components/acceso/PantallaDeAcceso"
import { useAuthHealthCheck } from "@/hooks/useAuthHealthCheck"
import { Button } from "@/library/atoms/button/Button"
import { Link } from "@/library/atoms/link/Link"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { PasswordInput } from "@/library/molecules/password-input/PasswordInput"
import { AuthCard } from "@/library/organisms/auth/Auth"
import { withGuestAuth } from "@/hoc/withGuestAuth"
import {
  getClientSessionUser,
  signInWithGoogleClient,
  signUpClient,
} from "@/lib/auth/clientAuth"
import { validateNewPasswordFields, PASSWORD_REQUIREMENTS_HINT } from "@/lib/auth/passwordValidation"

function RegisterPage() {
  const router = useRouter()
  const salud = useAuthHealthCheck()

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [fieldErrors, setFieldErrors] = useState({
    email: "",
    password: "",
    confirmPassword: "",
  })
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)

  const validateForm = useCallback(() => {
    const errors = { email: "", password: "", confirmPassword: "" }
    let ok = true
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      errors.email = "El correo electrónico es requerido"
      ok = false
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Ingresá un correo electrónico válido"
      ok = false
    }

    const passwordValidation = validateNewPasswordFields(password, confirmPassword)
    errors.password = passwordValidation.errors.password
    errors.confirmPassword = passwordValidation.errors.confirmPassword
    if (!passwordValidation.ok) ok = false

    setFieldErrors(errors)
    return ok
  }, [confirmPassword, email, password])

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setError("")
    setSuccess("")
    if (!validateForm()) return

    setIsLoading(true)
    try {
      const result = await signUpClient(email, password)
      if (result.error) {
        setError(result.error)
        return
      }
      if (result.needsEmailConfirmation) {
        setSuccess("Revisá tu correo para confirmar la cuenta antes de ingresar.")
        return
      }
      if (!result.signedIn) {
        setError("No pudimos completar el registro. Intentá de nuevo.")
        return
      }

      const sessionUser = await getClientSessionUser()
      const registeredEmail = email.trim().toLowerCase()
      if (!sessionUser || sessionUser.email.toLowerCase() !== registeredEmail) {
        setError(
          "La cuenta se creó pero no pudimos iniciar sesión automáticamente. Probá ingresar desde login.",
        )
        return
      }

      router.replace("/home")
    } catch {
      setError("Error al registrarse")
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogle = async () => {
    setGoogleLoading(true)
    setError("")
    try {
      const result = await signInWithGoogleClient()
      if (result.error) {
        setError(result.error)
        setGoogleLoading(false)
        return
      }
    } catch {
      setError("Error al registrarse con Google")
      setGoogleLoading(false)
    }
  }

  return (
    <PantallaDeAcceso>
      <AuthCard
        title="Crear cuenta"
        description={
          <>
            ¿Ya tenés una?{" "}
            <Link asChild>
              <NextLink href="/acceso-equipo">Iniciá sesión</NextLink>
            </Link>
          </>
        }
      >
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {success ? <Notice tone="ok">{success}</Notice> : null}
        {salud.checked && !salud.ok && salud.message ? <Notice tone="caution">{salud.message}</Notice> : null}
        <form className="flex flex-col gap-group" noValidate onSubmit={handleSubmit}>
          <CampoDeCorreo value={email} onChange={setEmail} error={fieldErrors.email || undefined} />
          <Field label="Contraseña" description={PASSWORD_REQUIREMENTS_HINT} error={fieldErrors.password || undefined}>
            <PasswordInput
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label="Confirmar contraseña" error={fieldErrors.confirmPassword || undefined}>
            <PasswordInput
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </Field>
          <Button type="submit" variant="ink" fullWidth loading={isLoading} loadingLabel="Creando cuenta">
            Registrarme
          </Button>
          <Button variant="outline" fullWidth loading={googleLoading} loadingLabel="Abriendo Google" onClick={() => void handleGoogle()}>
            Continuar con Google
          </Button>
        </form>
      </AuthCard>
    </PantallaDeAcceso>
  )
}

export default withGuestAuth(RegisterPage)
