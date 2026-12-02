"use client"

import { useState } from "react"

import { useAuth } from "@/context/AuthContextSupabase"
import { Button } from "@/library/atoms/button/Button"
import { Notice } from "@/library/molecules/notice/Notice"

/** Cierra la sesión y vuelve a abrir esta misma dirección (la invitación sigue su camino). */
export function CerrarSesionYSeguir() {
  const { logOut } = useAuth()
  const [saliendo, setSaliendo] = useState(false)
  const [error, setError] = useState(false)

  const salir = async () => {
    setSaliendo(true)
    setError(false)
    try {
      await logOut()
      window.location.reload()
    } catch {
      setError(true)
      setSaliendo(false)
    }
  }

  return (
    <>
      {error ? <Notice tone="danger">No pudimos cerrar la sesión. Intentá de nuevo.</Notice> : null}
      <Button variant="ink" fullWidth loading={saliendo} loadingLabel="Cerrando sesión" onClick={() => void salir()}>
        Cerrar sesión e ingresar con otra cuenta
      </Button>
    </>
  )
}
