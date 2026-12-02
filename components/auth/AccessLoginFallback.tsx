import { Spinner } from "@/library/atoms/spinner/Spinner"

export function AccessLoginFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas text-ink-muted">
      <Spinner label="Cargando" size="lg" />
    </div>
  )
}
