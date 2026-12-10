import { Loader2, MapPin } from "lucide-react"
import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from "react"
import { cn } from "../../lib/cn"
import { fieldStyles } from "../../atoms/input/Input"
import { Icon } from "../../atoms/icon/Icon"
import { Popover, PopoverAnchor, PopoverContent } from "../popover/Popover"

export type AddressSuggestion = {
  /** Identificador del proveedor: se usa para pedir el detalle al elegirla. */
  id: string
  /** Calle y número, o el nombre del lugar. */
  main: string
  /** Localidad, provincia. */
  secondary?: string
}

export type AddressFieldProps = Omit<ComponentProps<"input">, "value" | "onChange" | "size"> & {
  value: string
  /** Cada tecla: el texto queda tal cual aunque no se elija una sugerencia (sin señal, por ejemplo). */
  onValueChange: (text: string) => void
  /** Sugerencias para lo escrito. Se llama con una pausa, desde 3 letras; `signal` corta la anterior. */
  search: (text: string, signal: AbortSignal) => Promise<AddressSuggestion[]>
  /** Se eligió una sugerencia. */
  onPick: (suggestion: AddressSuggestion) => void
  size?: "compact" | "default"
  invalid?: boolean
  /** Texto chico al pie de la lista (atribución del proveedor). */
  footer?: string
}

const ESPERA_MS = 250
const MINIMO = 3

/**
 * Una dirección: se escribe libre y, mientras tanto, se ofrecen sugerencias para elegir.
 * Flechas para moverse, Enter para elegir, Escape para cerrar. Si no hay sugerencias
 * (sin señal, sin resultados) se guarda lo escrito. No sabe de qué servicio salen.
 */
export function AddressField({
  value,
  onValueChange,
  search,
  onPick,
  size,
  invalid,
  footer,
  className,
  onKeyDown,
  onBlur,
  "aria-invalid": ariaInvalid,
  ...props
}: AddressFieldProps) {
  const listId = useId()
  const [abierta, setAbierta] = useState(false)
  const [sugerencias, setSugerencias] = useState<AddressSuggestion[]>([])
  const [activa, setActiva] = useState(-1)
  const [buscando, setBuscando] = useState(false)
  // Solo se busca cuando escribe la persona (no al cargar un valor ni al elegir una sugerencia).
  const [consulta, setConsulta] = useState<string | null>(null)
  const buscarRef = useRef(search)
  useEffect(() => {
    buscarRef.current = search
  }, [search])

  useEffect(() => {
    if (consulta === null) return
    const texto = consulta.trim()
    if (texto.length < MINIMO) return
    const corte = new AbortController()
    const reloj = window.setTimeout(() => {
      setBuscando(true)
      buscarRef.current(texto, corte.signal).then(
        (lista) => {
          if (corte.signal.aborted) return
          setSugerencias(lista)
          setActiva(-1)
          setAbierta(lista.length > 0)
          setBuscando(false)
        },
        () => {
          if (corte.signal.aborted) return
          // Sin sugerencias se sigue escribiendo libre.
          setSugerencias([])
          setAbierta(false)
          setBuscando(false)
        },
      )
    }, ESPERA_MS)
    return () => {
      window.clearTimeout(reloj)
      corte.abort()
    }
  }, [consulta])

  const elegir = (s: AddressSuggestion) => {
    setConsulta(null)
    setAbierta(false)
    setSugerencias([])
    onPick(s)
  }

  const teclas = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    if (event.key === "Escape" && abierta) {
      event.preventDefault()
      setAbierta(false)
    } else if (event.key === "ArrowDown" && sugerencias.length) {
      event.preventDefault()
      setAbierta(true)
      setActiva((i) => (i + 1) % sugerencias.length)
    } else if (event.key === "ArrowUp" && sugerencias.length) {
      event.preventDefault()
      setAbierta(true)
      setActiva((i) => (i <= 0 ? sugerencias.length - 1 : i - 1))
    } else if (event.key === "Enter" && abierta && activa >= 0) {
      event.preventDefault()
      elegir(sugerencias[activa])
    }
  }

  const mostrar = abierta && sugerencias.length > 0
  return (
    <Popover open={mostrar} onOpenChange={setAbierta}>
      <PopoverAnchor asChild>
        <div className={cn(fieldStyles({ size }), "flex items-center gap-compact focus-within:outline-none", className)} data-invalid={invalid || undefined}>
          <Icon icon={MapPin} className="text-ink-muted" />
          <input
            {...props}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={mostrar}
            aria-controls={mostrar ? listId : undefined}
            aria-activedescendant={mostrar && activa >= 0 ? `${listId}-${activa}` : undefined}
            aria-invalid={invalid || ariaInvalid === true || ariaInvalid === "true" || undefined}
            autoComplete="off"
            value={value}
            onChange={(e) => {
              onValueChange(e.target.value)
              setConsulta(e.target.value)
              if (e.target.value.trim().length < MINIMO) {
                setSugerencias([])
                setAbierta(false)
              }
            }}
            onKeyDown={teclas}
            onBlur={(e) => {
              onBlur?.(e)
              // Deja terminar el clic en una sugerencia antes de cerrar.
              window.setTimeout(() => setAbierta(false), 150)
            }}
            className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle"
          />
          {buscando ? <Icon icon={Loader2} className="animate-spin text-ink-muted" /> : null}
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 p-related"
        // El foco se queda en el campo: se sigue escribiendo.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <ul id={listId} role="listbox" aria-label="Sugerencias de dirección" className="flex flex-col">
          {sugerencias.map((s, i) => (
            <li
              key={s.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === activa}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => elegir(s)}
              onMouseEnter={() => setActiva(i)}
              className={cn(
                "flex min-h-control-compact cursor-pointer flex-col justify-center rounded-compact px-compact py-related text-body",
                i === activa && "bg-surface-hover",
              )}
            >
              <span className="truncate">{s.main}</span>
              {s.secondary ? <span className="truncate text-meta text-ink-muted">{s.secondary}</span> : null}
            </li>
          ))}
        </ul>
        {footer ? <p className="px-compact pt-related text-micro text-ink-subtle">{footer}</p> : null}
      </PopoverContent>
    </Popover>
  )
}
