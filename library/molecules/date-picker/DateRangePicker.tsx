import { endOfMonth, format, startOfMonth, subDays, subMonths } from "date-fns"
import { es } from "date-fns/locale"
import { CalendarDays } from "lucide-react"
import { useState, useSyncExternalStore } from "react"
import type { DateRange } from "react-day-picker"
import { cn } from "../../lib/cn"
import { usePhone } from "../../lib/usePhone"
import { Button } from "../../atoms/button/Button"
import { fieldStyles } from "../../atoms/input/Input"
import { Icon } from "../../atoms/icon/Icon"
import { Calendar, calendarFullWidth } from "../calendar/Calendar"
import { Dialog, DialogContent, DialogTrigger } from "../dialog/Dialog"
import { Popover, PopoverContent, PopoverTrigger } from "../popover/Popover"

export type { DateRange }

export type DateRangePreset = { label: string; range: () => DateRange }

/** Atajos habituales para reportes (como Stripe y Linear). */
export const defaultRangePresets: DateRangePreset[] = [
  { label: "Últimos 7 días", range: () => ({ from: subDays(new Date(), 6), to: new Date() }) },
  { label: "Últimos 30 días", range: () => ({ from: subDays(new Date(), 29), to: new Date() }) },
  { label: "Este mes", range: () => ({ from: startOfMonth(new Date()), to: new Date() }) },
  {
    label: "Mes pasado",
    range: () => {
      const last = subMonths(new Date(), 1)
      return { from: startOfMonth(last), to: endOfMonth(last) }
    },
  },
]

function label(range: DateRange | undefined): string | undefined {
  if (!range?.from) return undefined
  const short = (date: Date) => format(date, "d MMM yyyy", { locale: es }).replace(".", "")
  return range.to ? `${short(range.from)} – ${short(range.to)}` : `Desde ${short(range.from)}`
}

export type DateRangePickerProps = {
  value: DateRange | undefined
  onChange: (range: DateRange | undefined) => void
  placeholder?: string
  /** Atajos a la izquierda del calendario. [] para no mostrar ninguno. */
  presets?: DateRangePreset[]
  size?: "compact" | "default"
  disabled?: boolean
  id?: string
  "aria-label"?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean | "true" | "false"
  className?: string
}

/** Dos meses solo si entran: pantalla ancha y con alto suficiente. Si no, uno. */
const DOS_MESES = "(min-width: 768px) and (min-height: 640px)"
function useEntranDosMeses() {
  return useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia(DOS_MESES)
      consulta.addEventListener("change", avisar)
      return () => consulta.removeEventListener("change", avisar)
    },
    () => window.matchMedia(DOS_MESES).matches,
    () => true,
  )
}

/**
 * Rango de fechas: un período de reporte o de facturación. Dos meses a la vista en
 * pantallas grandes; en el celular, uno en su propia hoja. Con atajos (últimos 30 días, este mes).
 * Se aplica con «Aplicar»: elegir un rango son dos clics y no tiene que cerrarse a mitad.
 */
export function DateRangePicker({
  value,
  onChange,
  placeholder = "Elegí un período",
  presets = defaultRangePresets,
  size,
  disabled,
  className,
  "aria-invalid": ariaInvalid,
  ...props
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange | undefined>(value)
  const text = label(value)
  const dosMeses = useEntranDosMeses()

  const phone = usePhone()

  const onOpenChange = (next: boolean) => {
    if (next) setDraft(value)
    setOpen(next)
  }
  const clear = () => {
    setDraft(undefined)
    onChange(undefined)
    setOpen(false)
  }
  const apply = () => {
    onChange(draft?.from && !draft.to ? { from: draft.from, to: draft.from } : draft)
    setOpen(false)
  }
  const draftText = label(draft) ?? "Elegí el primer día"

  const Trigger = phone ? DialogTrigger : PopoverTrigger
  const trigger = (
    <Trigger
      {...props}
      disabled={disabled}
      aria-invalid={ariaInvalid === true || ariaInvalid === "true" || undefined}
      className={cn(fieldStyles({ size }), "flex cursor-pointer items-center gap-compact text-left", !text && "text-ink-subtle", className)}
    >
      <Icon icon={CalendarDays} className="text-ink-muted" />
      <span className="min-w-0 flex-1 truncate">{text ?? placeholder}</span>
    </Trigger>
  )

  const calendar = (
    <Calendar
      mode="range"
      selected={draft}
      onSelect={setDraft}
      numberOfMonths={dosMeses ? 2 : 1}
      // Sin días del mes vecino: con dos meses a la vista, aparecían pintados dos veces dentro del rango.
      showOutsideDays={false}
      // Con dos meses, el anterior y el actual; con uno, el actual.
      defaultMonth={draft?.from ?? (dosMeses ? subMonths(new Date(), 1) : new Date())}
      classNames={{ months: "flex flex-col gap-group md:flex-row" }}
      className={phone ? calendarFullWidth : undefined}
    />
  )

  // Celular: una hoja propia, a lo ancho. Colgado del campo no entraba, y menos dentro de otro panel.
  if (phone) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        {trigger}
        <DialogContent
          title={props["aria-label"] ?? "Elegí las fechas"}
          description={<span aria-live="polite">{draftText}</span>}
          footer={
            <div className="grid grid-cols-2 gap-snug">
              <Button variant="outline" onClick={clear}>
                Limpiar
              </Button>
              <Button disabled={!draft?.from} onClick={apply}>
                Aplicar
              </Button>
            </div>
          }
        >
          {presets.length > 0 ? (
            <ul className="grid grid-cols-2 gap-compact pb-snug">
              {presets.map((preset) => (
                <li key={preset.label}>
                  <Button variant="outline" size="compact" fullWidth onClick={() => setDraft(preset.range())}>
                    {preset.label}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {calendar}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {trigger}
      <PopoverContent align="start" className="flex w-auto max-w-[calc(100vw-2*var(--space-group))] flex-row p-0">
        {presets.length > 0 ? (
          <ul className="flex w-44 shrink-0 flex-col gap-related border-r border-line p-snug">
            {presets.map((preset) => (
              <li key={preset.label}>
                <Button variant="ghost" size="compact" className="w-full justify-start" onClick={() => setDraft(preset.range())}>
                  {preset.label}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-col">
          {calendar}
          {/* Siempre a la vista, aunque el panel se desplace en una pantalla baja. */}
          <div className="sticky bottom-0 flex items-center justify-between gap-snug border-t border-line bg-canvas-overlay p-snug">
            <p className="text-meta text-ink-muted" aria-live="polite">
              {draftText}
            </p>
            <div className="flex gap-compact">
              <Button variant="ghost" size="compact" onClick={clear}>
                Limpiar
              </Button>
              <Button size="compact" disabled={!draft?.from} onClick={apply}>
                Aplicar
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
