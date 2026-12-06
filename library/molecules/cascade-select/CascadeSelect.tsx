import * as MenuPrimitive from "@radix-ui/react-dropdown-menu"
import { Check, ChevronDown, ChevronRight } from "lucide-react"
import { cn } from "../../lib/cn"
import { fieldStyles } from "../../atoms/input/Input"
import { Icon } from "../../atoms/icon/Icon"

export type CascadeSelectOption = { value: string; label: string; disabled?: boolean }
export type CascadeSelectGroup = { id: string; label: string; options: readonly CascadeSelectOption[] }

export type CascadeSelectProps = {
  groups: readonly CascadeSelectGroup[]
  value?: string
  onValueChange?: (value: string, groupId: string) => void
  placeholder?: string
  size?: "compact" | "default"
  invalid?: boolean
  disabled?: boolean
  /** id y aria-* van al botón que abre la lista: sirve dentro de un Field. */
  id?: string
  "aria-label"?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean | "true" | "false"
  "aria-required"?: boolean
  className?: string
}

const itemStyles = cn(
  "relative flex h-control-compact cursor-pointer select-none items-center gap-compact rounded-compact pl-compact text-body outline-none",
  "data-highlighted:bg-surface-hover data-[state=open]:bg-surface-hover",
  "data-disabled:cursor-not-allowed data-disabled:opacity-(--state-disabled-opacity)",
)

const panelStyles = cn(
  "z-(--z-overlay) rounded-control border border-line bg-canvas-overlay p-related text-ink shadow-overlay outline-none",
  "max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto",
)

/**
 * Elegir en dos niveles: primero el grupo, después la opción (por ejemplo, tipo
 * de usuario → rol). Mismo aspecto que Select. Con teclado: flecha a la derecha
 * entra al grupo, a la izquierda vuelve. Para una lista con títulos que se ve
 * entera de una vez, Select con grupos.
 */
export function CascadeSelect({
  groups,
  value,
  onValueChange,
  placeholder = "Elegí una opción",
  size,
  invalid,
  disabled,
  id,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  "aria-required": ariaRequired,
}: CascadeSelectProps) {
  const isInvalid = invalid || ariaInvalid === true || ariaInvalid === "true"
  const selectedGroup = groups.find((group) => group.options.some((option) => option.value === value))
  const selected = selectedGroup?.options.find((option) => option.value === value)

  return (
    <MenuPrimitive.Root>
      <MenuPrimitive.Trigger
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={isInvalid || undefined}
        aria-required={ariaRequired}
        data-placeholder={selected ? undefined : ""}
        className={cn(
          fieldStyles({ size }),
          "flex cursor-pointer items-center justify-between gap-compact text-left data-placeholder:text-ink-subtle",
          className,
        )}
      >
        <span className="min-w-0 truncate">
          {selected && selectedGroup ? (
            <>
              {selected.label}
              <span className="text-ink-muted"> · {selectedGroup.label}</span>
            </>
          ) : (
            placeholder
          )}
        </span>
        <Icon icon={ChevronDown} className="text-ink-muted" />
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={cn(panelStyles, "w-48 data-[state=open]:animate-enter [--motion-rise-from:-4px]")}
        >
          {groups.map((group) => {
            const isCurrent = group.id === selectedGroup?.id
            return (
              <MenuPrimitive.Sub key={group.id}>
                <MenuPrimitive.SubTrigger className={cn(itemStyles, "justify-between pr-compact", isCurrent && "text-action-text")}>
                  <span className="truncate">{group.label}</span>
                  <Icon icon={ChevronRight} className="text-ink-muted" />
                </MenuPrimitive.SubTrigger>
                <MenuPrimitive.Portal>
                  <MenuPrimitive.SubContent sideOffset={6} alignOffset={-5} collisionPadding={8} className={cn(panelStyles, "min-w-48")}>
                    <MenuPrimitive.Label className="px-compact pt-compact pb-related text-micro text-ink-muted uppercase">{group.label}</MenuPrimitive.Label>
                    <MenuPrimitive.RadioGroup value={value ?? ""} onValueChange={(next) => onValueChange?.(next, group.id)}>
                      {group.options.map((option) => (
                        <MenuPrimitive.RadioItem
                          key={option.value}
                          value={option.value}
                          disabled={option.disabled}
                          className={cn(itemStyles, "pr-block data-[state=checked]:text-action-text")}
                        >
                          {option.label}
                          <MenuPrimitive.ItemIndicator className="absolute right-compact inline-flex">
                            <Icon icon={Check} />
                          </MenuPrimitive.ItemIndicator>
                        </MenuPrimitive.RadioItem>
                      ))}
                    </MenuPrimitive.RadioGroup>
                  </MenuPrimitive.SubContent>
                </MenuPrimitive.Portal>
              </MenuPrimitive.Sub>
            )
          })}
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  )
}
